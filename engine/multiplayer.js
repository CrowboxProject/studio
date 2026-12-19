// /engine/multiplayer.js
import * as THREE from 'three';
import { Peer } from 'https://esm.sh/peerjs@1.5.5?bundle';

export function generateRoomCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export function normalizeRoomCode(input) {
  return String(input || '').replace(/\D/g, '').slice(0, 6);
}

export class RoomMultiplayer {
  constructor(engine, onStatus = null, onSceneSync = null, getSceneSnapshot = null) {
    this.engine = engine;
    this.onStatus = onStatus;
    this.onSceneSync = onSceneSync;
    this.getSceneSnapshot = getSceneSnapshot;
    this.peer = null;
    this.role = null;
    this.roomCode = '';
    this.connections = new Map();
    this.remotePlayers = new Map();
    this.remoteHolds = new Map();
    this._lastSentHold = -1;
    this._entriesRef = null;
    this._session = 0;
    this.lastBroadcast = 0;
    this.carryTargetId = null;
    this.carriedBy = null;
    this.clientId = `p_${Math.random().toString(36).slice(2, 8)}`;

    if (this.engine) {
      this.engine.onCarryStart = (id) => {
        this.carryTargetId = id;
        this.engine.setRemotePlayerCarried?.(id, true);
      };
      this.engine.onCarryEnd = (id) => {
        this.broadcast({ type: 'carry_end', clientId: this.clientId, targetId: id });
        this.carryTargetId = null;
        this.engine.setRemotePlayerCarried?.(id, false);
      };
    }
  }

  emitStatus(text) {
    this.onStatus?.(text);
  }

  get isConnected() {
    return Boolean(this.peer && !this.peer.destroyed);
  }

  teardown() {
    const session = ++this._session;
    this.broadcast({ type: 'bye', clientId: this.clientId });
    const oldPeer = this.peer;
    this.peer = null;
    this.connections.forEach((c) => {
      try {
        c.close();
      } catch {
        // ignore
      }
    });
    this.connections.clear();
    if (this.engine?.clearRemotePlayers) this.engine.clearRemotePlayers();
    if (this.engine?.setLocalPlayerCarried) this.engine.setLocalPlayerCarried(false);
    this.carryTargetId = null;
    this.carriedBy = null;
    this.remoteHolds.clear();
    this._lastSentHold = -1;
    this.role = null;
    this.roomCode = '';

    let release = Promise.resolve();
    if (oldPeer && !oldPeer.destroyed) {
      release = new Promise((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          resolve();
        };
        try {
          oldPeer.once('close', finish);
        } catch {
          // ignore
        }
        try {
          oldPeer.destroy();
        } catch {
          finish();
        }
        setTimeout(finish, 300);
      });
    }
    return { session, release };
  }

  hostRoom(code = generateRoomCode()) {
    const roomCode = normalizeRoomCode(code) || generateRoomCode();
    if (this.role === 'host' && this.roomCode === roomCode && this.isConnected) {
      this.emitStatus(`Room ${roomCode} (Host)`);
      return roomCode;
    }

    const { session, release } = this.teardown();
    this.role = 'host';
    this.roomCode = roomCode;
    this.emitStatus(`Hosting ${roomCode}...`);

    release.then(() => {
      if (this._session !== session) return;
      this.startHostPeer(roomCode, session, 0);
    });
    return roomCode;
  }

  startHostPeer(roomCode, session, attempt) {
    let peer;
    try {
      peer = new Peer(roomCode, { debug: 0 });
    } catch (err) {
      this.emitStatus(`Peer error: ${err?.type || err?.message || 'unknown'}`);
      return;
    }
    if (this._session !== session) {
      try {
        peer.destroy();
      } catch {
        // ignore
      }
      return;
    }
    this.peer = peer;

    peer.on('open', () => {
      if (this._session !== session || this.peer !== peer) return;
      this.emitStatus(`Room ${roomCode} (Host)`);
    });

    peer.on('connection', (conn) => {
      if (this._session !== session || this.peer !== peer) return;
      this.attachConnection(conn, session);
    });

    peer.on('error', (err) => {
      if (this._session !== session || this.peer !== peer) return;
      const type = err?.type || err?.message || 'unknown';
      if (type === 'unavailable-id' && attempt < 2) {
        this.emitStatus(`Rehosting ${roomCode}...`);
        this.peer = null;
        try {
          peer.destroy();
        } catch {
          // ignore
        }
        setTimeout(() => {
          if (this._session === session) {
            this.startHostPeer(roomCode, session, attempt + 1);
          }
        }, 400);
        return;
      }
      this.emitStatus(`Peer error: ${type}`);
    });
  }

  joinRoom(code) {
    const roomCode = normalizeRoomCode(code);
    if (roomCode.length !== 6) {
      this.emitStatus('Enter a 6-digit room code.');
      return;
    }
    if (this.role === 'guest' && this.roomCode === roomCode && this.isConnected) {
      this.emitStatus(
        `Room ${roomCode} (guest) · ${this.connections.size} peer(s)`
      );
      return;
    }

    const { session, release } = this.teardown();
    this.role = 'guest';
    this.roomCode = roomCode;
    this.emitStatus(`Connecting to ${roomCode}...`);

    release.then(() => {
      if (this._session !== session) return;
      this.startGuestPeer(roomCode, session);
    });
  }

  startGuestPeer(roomCode, session) {
    let peer;
    try {
      peer = new Peer(undefined, { debug: 0 });
    } catch (err) {
      this.emitStatus(`Join failed: ${err?.type || err?.message || 'unknown'}`);
      return;
    }
    if (this._session !== session) {
      try {
        peer.destroy();
      } catch {
        // ignore
      }
      return;
    }
    this.peer = peer;

    peer.on('open', () => {
      if (this._session !== session || this.peer !== peer) return;
      const conn = peer.connect(roomCode, { reliable: true });
      this.attachConnection(conn, session);
    });

    peer.on('error', (err) => {
      if (this._session !== session || this.peer !== peer) return;
      this.emitStatus(`Join failed: ${err?.type || err?.message || 'unknown'}`);
    });
  }

  attachConnection(conn, session) {
    conn.on('open', () => {
      if (this._session !== session) return;
      this.connections.set(conn.peer, conn);
      this.emitStatus(`Room ${this.roomCode} (${this.role}) · ${this.connections.size} peer(s)`);
      conn.send({ type: 'hello', clientId: this.clientId });

      // Send current editor scene to newly joined peers when hosting
      if (this.role === 'host' && this.getSceneSnapshot) {
        conn.send({
          type: 'scene_sync',
          clientId: this.clientId,
          snapshot: this.getSceneSnapshot()
        });
      }
    });

    conn.on('data', (msg) => {
      if (this._session !== session) return;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'bye') {
        const fromId = msg.clientId || conn.peer;
        this.removeRemotePlayer(fromId);
        this.clearRemoteHold(fromId);
        if (this.carryTargetId === fromId) this.carryTargetId = null;
        if (this.carriedBy === fromId) {
          this.carriedBy = null;
          this.engine.setLocalPlayerCarried?.(false);
        }
        return;
      }
      if (msg.type === 'scene_sync' && msg.snapshot) {
        if (msg.clientId !== this.clientId) {
          this.onSceneSync?.(msg.snapshot);
        }
        if (this.role === 'host') {
          this.broadcast(msg, conn.peer);
        }
        return;
      }
      if (msg.type === 'state') {
        const fromId = msg.clientId || conn.peer;
        if (fromId === this.carryTargetId) return;
        this.upsertRemotePlayer(fromId, msg.pos, msg.yaw);
        if (this.role === 'host') {
          this.broadcast(msg, conn.peer);
        }
        return;
      }
      if (msg.type === 'phys' && msg.state) {
        if (this.role === 'guest') {
          this.applyHostPhys(msg);
        }
        return;
      }
      if (msg.type === 'carry') {
        const fromId = msg.clientId || conn.peer;
        if (fromId === this.clientId) return;
        this.applyCarry(fromId, msg);
        if (this.role === 'host') {
          this.broadcast(msg, conn.peer);
        }
        return;
      }
      if (msg.type === 'carry_end') {
        const fromId = msg.clientId || conn.peer;
        if (fromId === this.clientId) return;
        this.applyCarryEnd(msg);
        if (this.role === 'host') {
          this.broadcast(msg, conn.peer);
        }
        return;
      }
      if (msg.type === 'hold') {
        const fromId = msg.clientId || conn.peer;
        if (fromId === this.clientId) return;
        this.handleRemoteHold(fromId, msg);
        if (this.role === 'host') {
          this.broadcast(msg, conn.peer);
        }
      }
    });

    const cleanup = () => {
      if (this._session !== session) return;
      this.connections.delete(conn.peer);
      this.removeRemotePlayer(conn.peer);
      this.clearRemoteHold(conn.peer);
      this.emitStatus(
        this.peer
          ? `Room ${this.roomCode} (${this.role}) · ${this.connections.size} peer(s)`
          : 'Offline'
      );
    };

    conn.on('close', cleanup);
    conn.on('error', cleanup);
  }

  applyHostPhys(msg) {
    if (!this.engine || !this.engine.applySyncState) return;
    const state = msg.state;
    const fromId = msg.clientId || 'host';
    const heldIndex = typeof state.held === 'number' ? state.held : -1;
    this.setRemoteHold(fromId, heldIndex);
    this.engine.applySyncState(state);
  }

  handleRemoteHold(clientId, msg) {
    if (!this.engine || clientId === this.clientId) return;
    const index = typeof msg.index === 'number' ? msg.index : -1;
    this.setRemoteHold(clientId, index);
    if (index >= 0 && msg.es) {
      this.engine.applyNetEntryState?.(index, msg.es);
    }
  }

  setRemoteHold(clientId, index) {
    const prev = this.remoteHolds.get(clientId);
    const prevIndex = typeof prev === 'number' ? prev : -1;
    if (prevIndex === index) return;
    if (prevIndex >= 0) this.engine.applyEntryHeld?.(prevIndex, false);
    if (index >= 0) this.engine.applyEntryHeld?.(index, true);
    this.remoteHolds.set(clientId, index);
  }

  clearRemoteHold(clientId) {
    const prev = this.remoteHolds.get(clientId);
    if (typeof prev === 'number' && prev >= 0) {
      this.engine.applyEntryHeld?.(prev, false);
    }
    this.remoteHolds.delete(clientId);
  }

  broadcastScene(snapshot) {
    if (!this.peer || this.connections.size === 0 || !snapshot) return;
    this.broadcast({
      type: 'scene_sync',
      clientId: this.clientId,
      snapshot
    });
  }

  applyCarry(fromId, msg) {
    if (!msg.targetId || !Array.isArray(msg.pos)) return;
    if (msg.targetId === this.clientId) {
      this.carriedBy = fromId;
      this.engine.setLocalPlayerCarried?.(true);
      this.engine.setLocalPlayerPose?.(msg.pos, msg.yaw);
    } else {
      this.engine.upsertRemotePlayer?.(msg.targetId, msg.pos, msg.yaw);
      this.engine.setRemotePlayerCarried?.(msg.targetId, true);
    }
  }

  applyCarryEnd(msg) {
    if (!msg || !msg.targetId) return;
    if (msg.targetId === this.clientId) {
      this.carriedBy = null;
      this.engine.setLocalPlayerCarried?.(false);
    } else {
      this.engine.setRemotePlayerCarried?.(msg.targetId, false);
    }
  }

  upsertRemotePlayer(id, pos, yaw = 0) {
    this.engine.upsertRemotePlayer?.(id, pos, yaw);
  }

  removeRemotePlayer(id) {
    this.engine.removeRemotePlayer?.(id);
    if (this.carryTargetId === id) this.carryTargetId = null;
  }

  broadcast(payload, excludePeerId = null) {
    this.connections.forEach((conn, peerId) => {
      if (peerId === excludePeerId || !conn.open) return;
      conn.send(payload);
    });
  }

  update(nowMs, dt) {
    this.engine.updateRemotePlayers?.(dt);

    if (!this.peer || this.connections.size === 0 || !this.engine.playerBody) return;

    if (this._entriesRef !== this.engine.physicsEntries) {
      this._entriesRef = this.engine.physicsEntries;
      this.remoteHolds.clear();
      this._lastSentHold = -1;
    }

    if (nowMs - this.lastBroadcast < 50) return;
    this.lastBroadcast = nowMs;

    const p = this.engine.playerBody.position;
    this.broadcast({
      type: 'state',
      clientId: this.clientId,
      pos: [p.x, p.y, p.z],
      yaw: this.engine.yaw
    });

    if (!this.engine.world) return;

    if (this.carryTargetId) {
      const carried = this.engine.remotePlayers?.get(this.carryTargetId);
      if (carried) {
        const gp = carried.group.position;
        this.broadcast({
          type: 'carry',
          clientId: this.clientId,
          targetId: carried.id,
          pos: [gp.x, gp.y, gp.z],
          yaw: carried.group.rotation.y
        });
      }
    }

    if (this.role === 'host') {
      const state = this.engine.getSyncState?.();
      if (state) {
        this.broadcast({ type: 'phys', clientId: this.clientId, state });
      }
    } else if (this.role === 'guest') {
      const entries = this.engine.physicsEntries || [];
      const heldIndex = this.engine.heldEntry ? entries.indexOf(this.engine.heldEntry) : -1;
      if (heldIndex !== this._lastSentHold || heldIndex >= 0) {
        const msg = { type: 'hold', clientId: this.clientId, index: heldIndex };
        if (heldIndex >= 0) {
          msg.es = this.engine.getEntryNetState?.(entries[heldIndex]);
        }
        this.broadcast(msg);
        this._lastSentHold = heldIndex;
      }
    }
  }

  disconnect() {
    this.teardown();
    this.emitStatus('Offline');
  }
}
