// /studio/blockly.js
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import { javascriptGenerator, Order } from 'blockly/javascript';
import * as En from 'blockly/msg/en';
import ace from 'ace-builds/src-noconflict/ace';
import 'ace-builds/src-noconflict/mode-javascript';
import 'ace-builds/src-noconflict/theme-textmate';

Blockly.setLocale(En);

const EVENT_COLOR = '#FFAB19';
const MOVE_COLOR = '#4C97FF';
const TEXT_COLOR = '#E6A91A';
const ACTION_COLOR = '#5CB1D6';

const TARGET_OPTIONS = [
  ['Global', 'global'],
  ['Attached Object', 'attached'],
  ['ID Object', 'id']
];

Blockly.common.defineBlocksWithJsonArray([
  {
    type: 'hat_when_start',
    message0: 'when game starts',
    nextStatement: null,
    colour: EVENT_COLOR,
    tooltip: 'Runs the blocks under this hat when the game starts.',
    helpUrl: ''
  },
  {
    type: 'hat_when_clicked',
    message0: 'when %1 clicked (ID %2)',
    args0: [
      { type: 'field_dropdown', name: 'TARGET', options: TARGET_OPTIONS },
      { type: 'field_input', name: 'TARGET_ID', text: 'object id' }
    ],
    nextStatement: null,
    colour: EVENT_COLOR,
    tooltip:
      'Runs when the player clicks. Global = any click. Attached Object = click the object this script is attached to. ID Object = click the object with the given ID.',
    helpUrl: ''
  },
  {
    type: 'hat_when_key',
    message0: 'when key %1 pressed for %2 (ID %3)',
    args0: [
      {
        type: 'field_dropdown',
        name: 'KEY',
        options: [
          ['space', 'Space'],
          ['E', 'KeyE'],
          ['W', 'KeyW'],
          ['A', 'KeyA'],
          ['S', 'KeyS'],
          ['D', 'KeyD'],
          ['up arrow', 'ArrowUp'],
          ['down arrow', 'ArrowDown'],
          ['left arrow', 'ArrowLeft'],
          ['right arrow', 'ArrowRight'],
          ['enter', 'Enter']
        ]
      },
      { type: 'field_dropdown', name: 'TARGET', options: TARGET_OPTIONS },
      { type: 'field_input', name: 'TARGET_ID', text: 'object id' }
    ],
    nextStatement: null,
    colour: EVENT_COLOR,
    tooltip:
      'Runs when the key is pressed. Global = always. Attached Object or ID Object = only while the player holds that object.',
    helpUrl: ''
  },
  {
    type: 'hat_when_receive',
    message0: 'when I receive message %1',
    args0: [{ type: 'field_input', name: 'MESSAGE', text: 'message' }],
    nextStatement: null,
    colour: EVENT_COLOR,
    tooltip: 'Runs the blocks under this hat when a matching message is broadcast.',
    helpUrl: ''
  },
  {
    type: 'event_broadcast',
    message0: 'broadcast message %1',
    args0: [{ type: 'field_input', name: 'MESSAGE', text: 'message' }],
    previousStatement: null,
    nextStatement: null,
    colour: EVENT_COLOR,
    tooltip: 'Send a message to every script that listens for it.',
    helpUrl: ''
  },
  {
    type: 'object_spawn',
    message0: 'create %1 at x %2 y %3 z %4 color %5',
    args0: [
      {
        type: 'field_dropdown',
        name: 'TYPE',
        options: [
          ['Box', 'box'],
          ['Cylinder', 'cylinder'],
          ['Sphere', 'sphere'],
          ['Slope', 'slope'],
          ['Triangle', 'triangle'],
          ['Barrier', 'barrier'],
          ['Sign', 'sign'],
          ['Light', 'light']
        ]
      },
      { type: 'input_value', name: 'X', check: 'Number' },
      { type: 'input_value', name: 'Y', check: 'Number' },
      { type: 'input_value', name: 'Z', check: 'Number' },
      { type: 'field_colour', name: 'COLOR', colour: '#b0b0b0' }
    ],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    colour: MOVE_COLOR,
    tooltip: 'Create a new object in the game at a position.',
    helpUrl: ''
  },
  {
    type: 'object_create',
    message0: 'new %1 at x %2 y %3 z %4 color %5',
    args0: [
      {
        type: 'field_dropdown',
        name: 'TYPE',
        options: [
          ['Box', 'box'],
          ['Cylinder', 'cylinder'],
          ['Sphere', 'sphere'],
          ['Slope', 'slope'],
          ['Triangle', 'triangle'],
          ['Barrier', 'barrier'],
          ['Sign', 'sign'],
          ['Light', 'light']
        ]
      },
      { type: 'input_value', name: 'X', check: 'Number' },
      { type: 'input_value', name: 'Y', check: 'Number' },
      { type: 'input_value', name: 'Z', check: 'Number' },
      { type: 'field_colour', name: 'COLOR', colour: '#b0b0b0' }
    ],
    inputsInline: true,
    output: 'Object',
    colour: MOVE_COLOR,
    tooltip: 'Create a new object in the game and return it for use in other object blocks.',
    helpUrl: ''
  },
  {
    type: 'object_attached',
    message0: 'attached object',
    output: 'Object',
    colour: MOVE_COLOR,
    tooltip: 'The object this script is attached to (or the script itself if it is not attached).',
    helpUrl: ''
  },
  {
    type: 'object_by_id_text',
    message0: 'object with ID %1',
    args0: [{ type: 'field_input', name: 'ID', text: 'object_id' }],
    output: 'Object',
    colour: MOVE_COLOR,
    tooltip: 'Get an object by typing its ID.',
    helpUrl: ''
  },
  {
    type: 'object_move_by',
    message0: 'move %1 by x %2 y %3 z %4',
    args0: [
      { type: 'input_value', name: 'OBJ', check: 'Object' },
      { type: 'input_value', name: 'X', check: 'Number' },
      { type: 'input_value', name: 'Y', check: 'Number' },
      { type: 'input_value', name: 'Z', check: 'Number' }
    ],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    colour: MOVE_COLOR,
    tooltip: 'Move an object by an offset.',
    helpUrl: ''
  },
  {
    type: 'object_set_pos',
    message0: 'set %1 position to x %2 y %3 z %4',
    args0: [
      { type: 'input_value', name: 'OBJ', check: 'Object' },
      { type: 'input_value', name: 'X', check: 'Number' },
      { type: 'input_value', name: 'Y', check: 'Number' },
      { type: 'input_value', name: 'Z', check: 'Number' }
    ],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    colour: MOVE_COLOR,
    tooltip: 'Move an object to a position.',
    helpUrl: ''
  },
  {
    type: 'object_turn',
    message0: 'turn %1 by %2 degrees',
    args0: [
      { type: 'input_value', name: 'OBJ', check: 'Object' },
      { type: 'input_value', name: 'DEG', check: 'Number' }
    ],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    colour: MOVE_COLOR,
    tooltip: 'Turn an object around the vertical axis.',
    helpUrl: ''
  },
  {
    type: 'object_pos_x',
    message0: 'X of %1',
    args0: [{ type: 'input_value', name: 'OBJ', check: 'Object' }],
    output: 'Number',
    colour: MOVE_COLOR,
    tooltip: 'The X position of an object.',
    helpUrl: ''
  },
  {
    type: 'object_pos_y',
    message0: 'Y of %1',
    args0: [{ type: 'input_value', name: 'OBJ', check: 'Object' }],
    output: 'Number',
    colour: MOVE_COLOR,
    tooltip: 'The Y position of an object.',
    helpUrl: ''
  },
  {
    type: 'object_pos_z',
    message0: 'Z of %1',
    args0: [{ type: 'input_value', name: 'OBJ', check: 'Object' }],
    output: 'Number',
    colour: MOVE_COLOR,
    tooltip: 'The Z position of an object.',
    helpUrl: ''
  },
  {
    type: 'object_id',
    message0: 'ID of %1',
    args0: [{ type: 'input_value', name: 'OBJ', check: 'Object' }],
    output: 'String',
    colour: MOVE_COLOR,
    tooltip: 'The ID of an object.',
    helpUrl: ''
  },
  {
    type: 'object_name',
    message0: 'name of %1',
    args0: [{ type: 'input_value', name: 'OBJ', check: 'Object' }],
    output: 'String',
    colour: MOVE_COLOR,
    tooltip: 'The name of an object.',
    helpUrl: ''
  },
  {
    type: 'text_say',
    message0: 'say %1 from %2',
    args0: [
      { type: 'input_value', name: 'TEXT' },
      { type: 'input_value', name: 'OBJ', check: 'Object' }
    ],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    colour: TEXT_COLOR,
    tooltip: 'Show text in a bubble next to an object.',
    helpUrl: ''
  },
  {
    type: 'text_say_for',
    message0: 'say %1 from %2 for %3 seconds',
    args0: [
      { type: 'input_value', name: 'TEXT' },
      { type: 'input_value', name: 'OBJ', check: 'Object' },
      { type: 'input_value', name: 'SECONDS', check: 'Number' }
    ],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    colour: TEXT_COLOR,
    tooltip: 'Show text in a bubble next to an object for some time.',
    helpUrl: ''
  },
  {
    type: 'controls_wait',
    message0: 'wait %1 seconds',
    args0: [{ type: 'input_value', name: 'SECONDS', check: 'Number' }],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    colour: '#FFAB19',
    tooltip: 'Pause this hat for some time.',
    helpUrl: ''
  }
]);

Blockly.common.defineBlocksWithJsonArray([
  {
    type: 'object_set_name',
    message0: 'set name of %1 to %2',
    args0: [
      { type: 'input_value', name: 'OBJ', check: 'Object' },
      { type: 'input_value', name: 'NAME' }
    ],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    colour: MOVE_COLOR,
    tooltip: 'Change the name of an object.',
    helpUrl: ''
  },
  {
    type: 'object_set_id',
    message0: 'set ID of %1 to %2',
    args0: [
      { type: 'input_value', name: 'OBJ', check: 'Object' },
      { type: 'input_value', name: 'ID' }
    ],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    colour: MOVE_COLOR,
    tooltip: 'Change the ID of an object.',
    helpUrl: ''
  },
  {
    type: 'object_set_color',
    message0: 'set color of %1 to %2',
    args0: [
      { type: 'input_value', name: 'OBJ', check: 'Object' },
      { type: 'field_colour', name: 'COLOR', colour: '#b0b0b0' }
    ],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    colour: MOVE_COLOR,
    tooltip: 'Change the color of an object.',
    helpUrl: ''
  },
  {
    type: 'object_set_material',
    message0: 'set material of %1 to %2',
    args0: [
      { type: 'input_value', name: 'OBJ', check: 'Object' },
      {
        type: 'field_dropdown',
        name: 'MATERIAL',
        options: [
          ['Smooth', 'smooth'],
          ['Bricks', 'bricks'],
          ['Grass', 'grass'],
          ['Dots', 'dots']
        ]
      }
    ],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    colour: MOVE_COLOR,
    tooltip: 'Change the material of an object.',
    helpUrl: ''
  },
  {
    type: 'object_set_shininess',
    message0: 'set shininess of %1 to %2',
    args0: [
      { type: 'input_value', name: 'OBJ', check: 'Object' },
      { type: 'input_value', name: 'VALUE', check: 'Number' }
    ],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    colour: MOVE_COLOR,
    tooltip: 'Change the shininess of an object (0 to 1).',
    helpUrl: ''
  },
  {
    type: 'object_set_physics',
    message0: 'set physics of %1 to %2',
    args0: [
      { type: 'input_value', name: 'OBJ', check: 'Object' },
      {
        type: 'field_dropdown',
        name: 'STATE',
        options: [
          ['On', 'on'],
          ['Off', 'off']
        ]
      }
    ],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    colour: MOVE_COLOR,
    tooltip: 'Turn physics on or off for an object.',
    helpUrl: ''
  },
  {
    type: 'object_set_weight',
    message0: 'set weight of %1 to %2',
    args0: [
      { type: 'input_value', name: 'OBJ', check: 'Object' },
      { type: 'input_value', name: 'VALUE', check: 'Number' }
    ],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    colour: MOVE_COLOR,
    tooltip: 'Change the weight of an object in pounds.',
    helpUrl: ''
  },
  {
    type: 'object_set_holdable',
    message0: 'set holdable of %1 to %2',
    args0: [
      { type: 'input_value', name: 'OBJ', check: 'Object' },
      {
        type: 'field_dropdown',
        name: 'STATE',
        options: [
          ['On', 'on'],
          ['Off', 'off']
        ]
      }
    ],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    colour: MOVE_COLOR,
    tooltip: 'Turn holdable on or off for an object.',
    helpUrl: ''
  },
  {
    type: 'object_set_scale',
    message0: 'set scale of %1 to x %2 y %3 z %4',
    args0: [
      { type: 'input_value', name: 'OBJ', check: 'Object' },
      { type: 'input_value', name: 'X', check: 'Number' },
      { type: 'input_value', name: 'Y', check: 'Number' },
      { type: 'input_value', name: 'Z', check: 'Number' }
    ],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    colour: MOVE_COLOR,
    tooltip: 'Change the scale of an object.',
    helpUrl: ''
  },
  {
    type: 'object_set_rotation',
    message0: 'set rotation of %1 to x %2 y %3 z %4',
    args0: [
      { type: 'input_value', name: 'OBJ', check: 'Object' },
      { type: 'input_value', name: 'X', check: 'Number' },
      { type: 'input_value', name: 'Y', check: 'Number' },
      { type: 'input_value', name: 'Z', check: 'Number' }
    ],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    colour: MOVE_COLOR,
    tooltip: 'Change the rotation of an object in degrees.',
    helpUrl: ''
  },
  {
    type: 'object_set_sign_text',
    message0: 'set sign text of %1 to %2',
    args0: [
      { type: 'input_value', name: 'OBJ', check: 'Object' },
      { type: 'input_value', name: 'TEXT' }
    ],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    colour: MOVE_COLOR,
    tooltip: 'Change the text of a sign.',
    helpUrl: ''
  },
  {
    type: 'object_set_font_size',
    message0: 'set sign font size of %1 to %2',
    args0: [
      { type: 'input_value', name: 'OBJ', check: 'Object' },
      { type: 'input_value', name: 'VALUE', check: 'Number' }
    ],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    colour: MOVE_COLOR,
    tooltip: 'Change the font size of a sign.',
    helpUrl: ''
  },
  {
    type: 'object_set_texture',
    message0: 'set texture of %1 to %2',
    args0: [
      { type: 'input_value', name: 'OBJ', check: 'Object' },
      { type: 'input_value', name: 'SRC' }
    ],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    colour: MOVE_COLOR,
    tooltip: 'Set a texture on an object from an image URL or data URL.',
    helpUrl: ''
  },
  {
    type: 'object_set_texture_mode',
    message0: 'set texture mode of %1 to %2',
    args0: [
      { type: 'input_value', name: 'OBJ', check: 'Object' },
      {
        type: 'field_dropdown',
        name: 'MODE',
        options: [
          ['Stretch', 'stretch'],
          ['Tile', 'tile'],
          ['Fit', 'fit']
        ]
      }
    ],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    colour: MOVE_COLOR,
    tooltip: 'Change how the texture is mapped on an object.',
    helpUrl: ''
  },
  {
    type: 'object_set_tile_distance',
    message0: 'set tile distance of %1 to %2',
    args0: [
      { type: 'input_value', name: 'OBJ', check: 'Object' },
      { type: 'input_value', name: 'VALUE', check: 'Number' }
    ],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    colour: MOVE_COLOR,
    tooltip: 'Change the tile distance for tiled textures.',
    helpUrl: ''
  },
  {
    type: 'object_clear_texture',
    message0: 'remove texture of %1',
    args0: [{ type: 'input_value', name: 'OBJ', check: 'Object' }],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    colour: MOVE_COLOR,
    tooltip: 'Remove the custom texture of an object.',
    helpUrl: ''
  },
  {
    type: 'object_attach',
    message0: 'attach %1 to %2',
    args0: [
      { type: 'input_value', name: 'OBJ', check: 'Object' },
      { type: 'input_value', name: 'TO', check: 'Object' }
    ],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    colour: MOVE_COLOR,
    tooltip: 'Attach an object to another object.',
    helpUrl: ''
  },
  {
    type: 'object_detach',
    message0: 'detach %1',
    args0: [{ type: 'input_value', name: 'OBJ', check: 'Object' }],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    colour: MOVE_COLOR,
    tooltip: 'Detach an object from its parent object.',
    helpUrl: ''
  }
]);

let sceneObjectOptions = [['(no objects)', '']];

function setSceneObjectOptions(list) {
  const opts = [];
  const seen = new Set();
  (Array.isArray(list) ? list : []).forEach((o) => {
    if (!o || !o.id) return;
    const id = String(o.id);
    if (seen.has(id)) return;
    seen.add(id);
    opts.push([`${o.name || 'Object'} (${id})`, id]);
  });
  sceneObjectOptions = opts.length ? opts : [['(no objects)', '']];
}

function ensureSceneObjectOption(id) {
  if (!id) return;
  const key = String(id);
  if (sceneObjectOptions.some((o) => o[1] === key)) return;
  if (sceneObjectOptions.length === 1 && sceneObjectOptions[0][1] === '') {
    sceneObjectOptions = [];
  }
  sceneObjectOptions.push([`ID: ${key}`, key]);
}

function collectSavedDropdownIds(node) {
  if (!node) return;
  if (Array.isArray(node)) {
    node.forEach(collectSavedDropdownIds);
    return;
  }
  if (typeof node !== 'object') return;
  if (node.type === 'object_by_id_dropdown' && node.fields && node.fields.ID) {
    ensureSceneObjectOption(node.fields.ID);
  }
  Object.values(node).forEach(collectSavedDropdownIds);
}

Blockly.common.defineBlocks({
  object_by_id_dropdown: {
    init: function () {
      this.jsonInit({
        type: 'object_by_id_dropdown',
        message0: 'ID object %1',
        args0: [
          {
            type: 'field_dropdown',
            name: 'ID',
            options: sceneObjectOptions
          }
        ],
        output: 'Object',
        colour: MOVE_COLOR,
        tooltip: 'Get an object from the scene by its ID from a dropdown list.',
        helpUrl: ''
      });
    }
  }
});

javascriptGenerator.forBlock.hat_when_start = function () {
  return '';
};
javascriptGenerator.forBlock.hat_when_clicked = function () {
  return '';
};
javascriptGenerator.forBlock.hat_when_key = function () {
  return '';
};
javascriptGenerator.forBlock.hat_when_receive = function () {
  return '';
};

javascriptGenerator.forBlock.event_broadcast = function (block, generator) {
  const message = generator.quote_(block.getFieldValue('MESSAGE') || '');
  return `api.broadcast(${message});\n`;
};

function getObjectExpr(block, generator, inputName = 'OBJ') {
  const code = generator.valueToCode(block, inputName, Order.NONE);
  return code ? `(${code})` : 'object';
}

function getCreateArgs(block, generator) {
  const type = generator.quote_(block.getFieldValue('TYPE') || 'box');
  const x = generator.valueToCode(block, 'X', Order.NONE) || '0';
  const y = generator.valueToCode(block, 'Y', Order.NONE) || '0';
  const z = generator.valueToCode(block, 'Z', Order.NONE) || '0';
  const color = generator.quote_(block.getFieldValue('COLOR') || '#b0b0b0');
  return { type, x, y, z, color };
}

javascriptGenerator.forBlock.object_spawn = function (block, generator) {
  const a = getCreateArgs(block, generator);
  return `api.createObject(${a.type}, ${a.x}, ${a.y}, ${a.z}, ${a.color});\n`;
};

javascriptGenerator.forBlock.object_create = function (block, generator) {
  const a = getCreateArgs(block, generator);
  return [`api.createObject(${a.type}, ${a.x}, ${a.y}, ${a.z}, ${a.color})`, Order.ATOMIC];
};

javascriptGenerator.forBlock.object_attached = function () {
  return ['object', Order.ATOMIC];
};

javascriptGenerator.forBlock.object_set_name = function (block, generator) {
  const obj = getObjectExpr(block, generator);
  const value = generator.valueToCode(block, 'NAME', Order.NONE) || "''";
  return `${obj}.setName(${value});\n`;
};

javascriptGenerator.forBlock.object_set_id = function (block, generator) {
  const obj = getObjectExpr(block, generator);
  const value = generator.valueToCode(block, 'ID', Order.NONE) || "''";
  return `${obj}.setId(${value});\n`;
};

javascriptGenerator.forBlock.object_set_color = function (block, generator) {
  const obj = getObjectExpr(block, generator);
  const color = generator.quote_(block.getFieldValue('COLOR') || '#b0b0b0');
  return `${obj}.setColor(${color});\n`;
};

javascriptGenerator.forBlock.object_set_material = function (block, generator) {
  const obj = getObjectExpr(block, generator);
  const material = generator.quote_(block.getFieldValue('MATERIAL') || 'smooth');
  return `${obj}.setMaterial(${material});\n`;
};

javascriptGenerator.forBlock.object_set_shininess = function (block, generator) {
  const obj = getObjectExpr(block, generator);
  const value = generator.valueToCode(block, 'VALUE', Order.NONE) || '0.5';
  return `${obj}.setShininess(${value});\n`;
};

javascriptGenerator.forBlock.object_set_physics = function (block, generator) {
  const obj = getObjectExpr(block, generator);
  const on = block.getFieldValue('STATE') === 'on';
  return `${obj}.setPhysics(${on ? 'true' : 'false'});\n`;
};

javascriptGenerator.forBlock.object_set_weight = function (block, generator) {
  const obj = getObjectExpr(block, generator);
  const value = generator.valueToCode(block, 'VALUE', Order.NONE) || '10';
  return `${obj}.setWeight(${value});\n`;
};

javascriptGenerator.forBlock.object_set_holdable = function (block, generator) {
  const obj = getObjectExpr(block, generator);
  const on = block.getFieldValue('STATE') === 'on';
  return `${obj}.setHoldable(${on ? 'true' : 'false'});\n`;
};

javascriptGenerator.forBlock.object_set_scale = function (block, generator) {
  const obj = getObjectExpr(block, generator);
  const x = generator.valueToCode(block, 'X', Order.NONE) || '1';
  const y = generator.valueToCode(block, 'Y', Order.NONE) || '1';
  const z = generator.valueToCode(block, 'Z', Order.NONE) || '1';
  return `${obj}.setScale(${x}, ${y}, ${z});\n`;
};

javascriptGenerator.forBlock.object_set_rotation = function (block, generator) {
  const obj = getObjectExpr(block, generator);
  const x = generator.valueToCode(block, 'X', Order.NONE) || '0';
  const y = generator.valueToCode(block, 'Y', Order.NONE) || '0';
  const z = generator.valueToCode(block, 'Z', Order.NONE) || '0';
  return `${obj}.setRotation(${x}, ${y}, ${z});\n`;
};

javascriptGenerator.forBlock.object_set_sign_text = function (block, generator) {
  const obj = getObjectExpr(block, generator);
  const text = generator.valueToCode(block, 'TEXT', Order.NONE) || "''";
  return `${obj}.setSignText(${text});\n`;
};

javascriptGenerator.forBlock.object_set_font_size = function (block, generator) {
  const obj = getObjectExpr(block, generator);
  const value = generator.valueToCode(block, 'VALUE', Order.NONE) || '56';
  return `${obj}.setFontSize(${value});\n`;
};

javascriptGenerator.forBlock.object_set_texture = function (block, generator) {
  const obj = getObjectExpr(block, generator);
  const src = generator.valueToCode(block, 'SRC', Order.NONE) || "''";
  return `${obj}.setTexture(${src});\n`;
};

javascriptGenerator.forBlock.object_set_texture_mode = function (block, generator) {
  const obj = getObjectExpr(block, generator);
  const mode = generator.quote_(block.getFieldValue('MODE') || 'stretch');
  return `${obj}.setTextureMode(${mode});\n`;
};

javascriptGenerator.forBlock.object_set_tile_distance = function (block, generator) {
  const obj = getObjectExpr(block, generator);
  const value = generator.valueToCode(block, 'VALUE', Order.NONE) || '1';
  return `${obj}.setTileDistance(${value});\n`;
};

javascriptGenerator.forBlock.object_clear_texture = function (block, generator) {
  const obj = getObjectExpr(block, generator);
  return `${obj}.clearTexture();\n`;
};

javascriptGenerator.forBlock.object_attach = function (block, generator) {
  const obj = getObjectExpr(block, generator);
  const other = getObjectExpr(block, generator, 'TO');
  return `${obj}.attachTo(${other});\n`;
};

javascriptGenerator.forBlock.object_detach = function (block, generator) {
  const obj = getObjectExpr(block, generator);
  return `${obj}.detach();\n`;
};

javascriptGenerator.forBlock.object_by_id_dropdown = function (block, generator) {
  const id = block.getFieldValue('ID') || '';
  return [`api.getObjectById(${generator.quote_(String(id))})`, Order.ATOMIC];
};

javascriptGenerator.forBlock.object_by_id_text = function (block, generator) {
  const id = block.getFieldValue('ID') || '';
  return [`api.getObjectById(${generator.quote_(String(id))})`, Order.ATOMIC];
};

javascriptGenerator.forBlock.object_move_by = function (block, generator) {
  const obj = getObjectExpr(block, generator);
  const x = generator.valueToCode(block, 'X', Order.NONE) || '0';
  const y = generator.valueToCode(block, 'Y', Order.NONE) || '0';
  const z = generator.valueToCode(block, 'Z', Order.NONE) || '0';
  return `${obj}.move(${x}, ${y}, ${z});\n`;
};

javascriptGenerator.forBlock.object_set_pos = function (block, generator) {
  const obj = getObjectExpr(block, generator);
  const x = generator.valueToCode(block, 'X', Order.NONE) || '0';
  const y = generator.valueToCode(block, 'Y', Order.NONE) || '0';
  const z = generator.valueToCode(block, 'Z', Order.NONE) || '0';
  return `${obj}.setPosition(${x}, ${y}, ${z});\n`;
};

javascriptGenerator.forBlock.object_turn = function (block, generator) {
  const obj = getObjectExpr(block, generator);
  const deg = generator.valueToCode(block, 'DEG', Order.NONE) || '0';
  return `${obj}.turn(${deg});\n`;
};

javascriptGenerator.forBlock.object_pos_x = function (block, generator) {
  return [`${getObjectExpr(block, generator)}.getPosition().x`, Order.MEMBER];
};
javascriptGenerator.forBlock.object_pos_y = function (block, generator) {
  return [`${getObjectExpr(block, generator)}.getPosition().y`, Order.MEMBER];
};
javascriptGenerator.forBlock.object_pos_z = function (block, generator) {
  return [`${getObjectExpr(block, generator)}.getPosition().z`, Order.MEMBER];
};
javascriptGenerator.forBlock.object_id = function (block, generator) {
  return [`${getObjectExpr(block, generator)}.id`, Order.MEMBER];
};
javascriptGenerator.forBlock.object_name = function (block, generator) {
  return [`${getObjectExpr(block, generator)}.name`, Order.MEMBER];
};

javascriptGenerator.forBlock.text_say = function (block, generator) {
  const text = generator.valueToCode(block, 'TEXT', Order.NONE) || "''";
  const obj = getObjectExpr(block, generator);
  return `api.say(${text}, undefined, ${obj});\n`;
};

javascriptGenerator.forBlock.text_say_for = function (block, generator) {
  const text = generator.valueToCode(block, 'TEXT', Order.NONE) || "''";
  const seconds = generator.valueToCode(block, 'SECONDS', Order.NONE) || '2';
  const obj = getObjectExpr(block, generator);
  return `api.say(${text}, ${seconds}, ${obj});\n`;
};

javascriptGenerator.forBlock.controls_wait = function (block, generator) {
  const seconds = generator.valueToCode(block, 'SECONDS', Order.NONE) || '1';
  return `await api.wait(1000 * (Number(${seconds}) || 0));\n`;
};

// Procedures become async so they can contain wait blocks.
javascriptGenerator.forBlock.procedures_callreturn = function (block, generator) {
  const name = generator.getProcedureName(block.getFieldValue('NAME'));
  const args = [];
  const models = block.getVarModels();
  for (let i = 0; i < models.length; i++) {
    args.push(generator.valueToCode(block, 'ARG' + i, Order.NONE) || 'null');
  }
  return [`(await ${name}(${args.join(', ')}))`, Order.ATOMIC];
};
javascriptGenerator.forBlock.procedures_callnoreturn = function (block, generator) {
  return javascriptGenerator.forBlock.procedures_callreturn(block, generator)[0] + ';\n';
};

function numShadow(n) {
  return { shadow: { type: 'math_number', fields: { NUM: n } } };
}
function textShadow(s) {
  return { shadow: { type: 'text', fields: { TEXT: s } } };
}
function objShadow() {
  return { shadow: { type: 'object_attached' } };
}
function blk(type, inputs) {
  const item = { kind: 'block', type };
  if (inputs) item.inputs = inputs;
  return item;
}

function getToolbox() {
  return {
    kind: 'categoryToolbox',
    contents: [
      {
        kind: 'category',
        name: 'Events',
        colour: EVENT_COLOR,
        contents: [
          blk('hat_when_start'),
          blk('hat_when_clicked'),
          blk('hat_when_key'),
          blk('hat_when_receive'),
          blk('event_broadcast')
        ]
      },
      {
        kind: 'category',
        name: 'Movement',
        colour: MOVE_COLOR,
        contents: [
          blk('object_move_by', {
            OBJ: objShadow(),
            X: numShadow(0),
            Y: numShadow(1),
            Z: numShadow(0)
          }),
          blk('object_set_pos', {
            OBJ: objShadow(),
            X: numShadow(0),
            Y: numShadow(1),
            Z: numShadow(0)
          }),
          blk('object_turn', { OBJ: objShadow(), DEG: numShadow(90) })
        ]
      },
      {
        kind: 'category',
        name: 'Objects',
        colour: MOVE_COLOR,
        contents: [
          blk('object_spawn', {
            X: numShadow(0),
            Y: numShadow(1),
            Z: numShadow(0)
          }),
          blk('object_create', {
            X: numShadow(0),
            Y: numShadow(1),
            Z: numShadow(0)
          }),
          blk('object_attached'),
          blk('object_by_id_dropdown'),
          blk('object_by_id_text'),
          blk('object_id', { OBJ: objShadow() }),
          blk('object_name', { OBJ: objShadow() }),
          blk('object_pos_x', { OBJ: objShadow() }),
          blk('object_pos_y', { OBJ: objShadow() }),
          blk('object_pos_z', { OBJ: objShadow() })
        ]
      },
      {
        kind: 'category',
        name: 'Properties',
        colour: MOVE_COLOR,
        contents: [
          blk('object_set_name', { OBJ: objShadow(), NAME: textShadow('New name') }),
          blk('object_set_id', { OBJ: objShadow(), ID: textShadow('object_id') }),
          blk('object_set_color', { OBJ: objShadow() }),
          blk('object_set_material', { OBJ: objShadow() }),
          blk('object_set_shininess', { OBJ: objShadow(), VALUE: numShadow(0.5) }),
          blk('object_set_physics', { OBJ: objShadow() }),
          blk('object_set_weight', { OBJ: objShadow(), VALUE: numShadow(10) }),
          blk('object_set_holdable', { OBJ: objShadow() }),
          blk('object_set_scale', {
            OBJ: objShadow(),
            X: numShadow(1),
            Y: numShadow(1),
            Z: numShadow(1)
          }),
          blk('object_set_rotation', {
            OBJ: objShadow(),
            X: numShadow(0),
            Y: numShadow(90),
            Z: numShadow(0)
          }),
          blk('object_set_sign_text', { OBJ: objShadow(), TEXT: textShadow('New sign') }),
          blk('object_set_font_size', { OBJ: objShadow(), VALUE: numShadow(56) }),
          blk('object_set_texture', { OBJ: objShadow(), SRC: textShadow('url') }),
          blk('object_set_texture_mode', { OBJ: objShadow() }),
          blk('object_set_tile_distance', { OBJ: objShadow(), VALUE: numShadow(1) }),
          blk('object_clear_texture', { OBJ: objShadow() }),
          blk('object_attach', { OBJ: objShadow(), TO: objShadow() }),
          blk('object_detach', { OBJ: objShadow() })
        ]
      },
      {
        kind: 'category',
        name: 'Text',
        colour: TEXT_COLOR,
        contents: [
          blk('text_say', { TEXT: textShadow('Hello!'), OBJ: objShadow() }),
          blk('text_say_for', {
            TEXT: textShadow('Hello!'),
            OBJ: objShadow(),
            SECONDS: numShadow(2)
          }),
          blk('text'),
          blk('text_join'),
          blk('text_length'),
          blk('text_isEmpty'),
          blk('text_charAt'),
          blk('text_append')
        ]
      },
      {
        kind: 'category',
        name: 'Control',
        colour: '#FFAB19',
        contents: [
          blk('controls_wait', { SECONDS: numShadow(1) }),
          blk('controls_if'),
          blk('controls_repeat_ext'),
          blk('controls_whileUntil'),
          blk('controls_for'),
          blk('controls_forEach'),
          blk('controls_flow_statements')
        ]
      },
      {
        kind: 'category',
        name: 'Logic',
        colour: '#5B80A5',
        contents: [
          blk('logic_compare'),
          blk('logic_operation'),
          blk('logic_negate'),
          blk('logic_boolean'),
          blk('logic_null'),
          blk('logic_ternary')
        ]
      },
      {
        kind: 'category',
        name: 'Math',
        colour: '#5B67A5',
        contents: [
          blk('math_number'),
          blk('math_arithmetic'),
          blk('math_single'),
          blk('math_round'),
          blk('math_modulo'),
          blk('math_random_int'),
          blk('math_random_float'),
          blk('math_constrain'),
          blk('math_number_property'),
          blk('math_change')
        ]
      },
      {
        kind: 'category',
        name: 'Variables',
        custom: 'VARIABLE',
        colour: '#A55B80'
      },
      {
        kind: 'category',
        name: 'Functions',
        custom: 'PROCEDURE',
        colour: '#995BA5'
      }
    ]
  };
}

function createStarterBlocks() {
  return {
    languageVersion: 0,
    blocks: {
      languageVersion: 0,
      blocks: [
        {
          type: 'hat_when_clicked',
          x: 40,
          y: 40,
          next: {
            block: {
              type: 'text_say',
              inputs: {
                TEXT: {
                  block: {
                    type: 'text',
                    fields: { TEXT: 'Hello!' }
                  }
                }
              }
            }
          }
        }
      ]
    }
  };
}

function hatKind(block) {
  switch (block.type) {
    case 'hat_when_start':
      return 'start';
    case 'hat_when_key':
      return 'key';
    case 'hat_when_receive':
      return 'receive';
    case 'hat_when_clicked':
    default:
      return 'clicked';
  }
}

function readHatTarget(block) {
  const raw = block.getFieldValue('TARGET');
  const target = raw === 'attached' || raw === 'id' ? raw : 'global';
  const targetId = String(block.getFieldValue('TARGET_ID') || '').trim();
  return { target, targetId };
}

export function compileWorkspace(workspace) {
  const gen = javascriptGenerator;
  gen.init(workspace);
  const topBlocks = workspace.getTopBlocks(true);

  // Procedure definitions do not run on their own. They only exist so hats can call them.
  for (const block of topBlocks) {
    if (block.type.startsWith('procedures_def')) {
      try {
        gen.blockToCode(block);
      } catch (err) {
        console.warn('Could not compile procedure:', err);
      }
    }
  }

  const hats = [];
  for (const block of topBlocks) {
    if (!block.type.startsWith('hat_')) continue;
    let code = gen.blockToCode(block);
    if (Array.isArray(code)) code = code[0];
    const entry = {
      kind: hatKind(block),
      code: String(code || '')
    };
    if (block.type === 'hat_when_clicked') {
      const t = readHatTarget(block);
      entry.target = t.target;
      entry.targetId = t.targetId;
    }
    if (block.type === 'hat_when_key') {
      entry.key = block.getFieldValue('KEY') || 'Space';
      const t = readHatTarget(block);
      entry.target = t.target;
      entry.targetId = t.targetId;
    }
    if (block.type === 'hat_when_receive') {
      entry.message = block.getFieldValue('MESSAGE') || '';
    }
    hats.push(entry);
  }

  const defs = [];
  for (const [key, value] of Object.entries(gen.definitions_ || {})) {
    if (typeof value !== 'string') continue;
    if (key.startsWith('%')) {
      defs.push(value.replace(/^function /, 'async function '));
    } else {
      defs.push(value);
    }
  }

  const compiled = { defs: defs.join('\n\n'), hats };
  validateCompiled(compiled);
  return compiled;
}

function factorySource(compiled) {
  const defs = compiled && typeof compiled.defs === 'string' ? compiled.defs : '';
  const hats = compiled && Array.isArray(compiled.hats) ? compiled.hats : [];
  const hatSrc = hats
    .map((hat) => {
      const kind = hat && typeof hat.kind === 'string' ? hat.kind : 'clicked';
      const key = hat && typeof hat.key === 'string' ? hat.key : '';
      const message = hat && typeof hat.message === 'string' ? hat.message : '';
      const target = hat && typeof hat.target === 'string' ? hat.target : 'global';
      const targetId = hat && typeof hat.targetId === 'string' ? hat.targetId : '';
      const code = hat && typeof hat.code === 'string' ? hat.code : '';
      return `{ kind: ${JSON.stringify(kind)}, key: ${JSON.stringify(key)}, message: ${JSON.stringify(message)}, target: ${JSON.stringify(target)}, targetId: ${JSON.stringify(targetId)}, fn: async function() {\n${code}\n} }`;
    })
    .join(',\n');
  return `${defs}\nreturn [\n${hatSrc}\n];`;
}

export function validateCompiled(compiled) {
  // This checks syntax only. The hat functions are not called here.
  new Function('object', 'api', factorySource(compiled));
}

function scriptTitle(obj) {
  const name = obj && obj.name ? obj.name : 'Script';
  const id = obj && obj.userData && obj.userData.id ? obj.userData.id : '';
  return `Script: ${name}${id ? ' (ID: ' + id + ')' : ''}`;
}

let workspace = null;
let activeScript = null;
let currentHandlers = null;
let editorMode = 'blocks';
let jsEditor = null;

const JS_STARTER = `onStart(async () => {
  api.say('Hello!', 2, object);
});
`;

function ensureJsEditor() {
  if (jsEditor) return jsEditor;
  const el = document.getElementById('js-code');
  if (!el) return null;
  jsEditor = ace.edit(el);
  jsEditor.session.setMode('ace/mode/javascript');
  jsEditor.session.setUseWorker(false);
  jsEditor.session.setTabSize(2);
  jsEditor.session.setUseSoftTabs(true);
  jsEditor.setTheme('ace/theme/textmate');
  jsEditor.setOptions({ showPrintMargin: false, fontSize: 13 });
  jsEditor.renderer.setScrollMargin(8, 8, 8, 8);
  window.addEventListener('resize', () => {
    if (editorMode === 'js') jsEditor?.resize();
  });
  return jsEditor;
}

function normalizeMode(data) {
  if (!data || typeof data !== 'object') return 'blocks';
  if (data.mode === 'js') return 'js';
  if (data.compiled && data.compiled.mode === 'js') return 'js';
  return 'blocks';
}

function getSavedJs(data) {
  if (!data || typeof data !== 'object') return '';
  if (typeof data.js === 'string' && data.js.trim()) return data.js;
  if (data.compiled && data.compiled.mode === 'js' && typeof data.compiled.js === 'string') {
    return data.compiled.js;
  }
  return '';
}

function getJsSource() {
  return ensureJsEditor()?.getValue() || '';
}

function setJsSource(source) {
  ensureJsEditor()?.setValue(source || '', -1);
}

function validateJs(source) {
  new Function('object', 'api', 'onStart', 'onClicked', 'onKey', 'onReceive', source);
}

function updateModeUi() {
  const overlay = document.getElementById('blockly-overlay');
  if (!overlay) return;
  overlay.classList.toggle('js-mode', editorMode === 'js');
  document.getElementById('btn-mode-blocks')?.classList.toggle('active', editorMode === 'blocks');
  document.getElementById('btn-mode-js')?.classList.toggle('active', editorMode === 'js');
}

function switchMode(mode) {
  if (!workspace && !activeScript) return;
  editorMode = mode === 'js' ? 'js' : 'blocks';
  setScriptEditorStatus('');
  updateModeUi();
  requestAnimationFrame(() => {
    if (editorMode === 'js') {
      jsEditor?.resize(true);
    } else if (workspace) {
      Blockly.svgResize(workspace);
    }
  });
}

export function isScriptEditorOpen() {
  return Boolean(workspace);
}

export function setScriptEditorStatus(text) {
  const el = document.getElementById('blockly-status');
  if (el) el.textContent = text || '';
}

function collectScriptData() {
  const mode = editorMode === 'js' ? 'js' : 'blocks';
  const blocks = workspace ? Blockly.serialization.workspaces.save(workspace) : null;
  const js = getJsSource();
  if (mode === 'js') {
    validateJs(js);
    return {
      mode: 'js',
      js,
      blocks,
      compiled: { mode: 'js', js, defs: '', hats: [] }
    };
  }
  const compiled = compileWorkspace(workspace);
  return { mode: 'blocks', js, blocks, compiled };
}

function applyScriptData(data, statusText) {
  if (!activeScript) return;
  activeScript.userData.script = data;
  setScriptEditorStatus(statusText || '');
  currentHandlers?.onSave?.(data);
}

function handleSave() {
  if (!workspace || !activeScript) return;
  try {
    const data = collectScriptData();
    applyScriptData(data, 'Saved.');
  } catch (err) {
    setScriptEditorStatus('Could not save: ' + err.message);
  }
}

function handleRun() {
  if (!workspace || !activeScript) return;
  try {
    const data = collectScriptData();
    applyScriptData(data, 'Running...');
    currentHandlers?.onRun?.(data);
  } catch (err) {
    setScriptEditorStatus('Could not run: ' + err.message);
  }
}

export function openScriptEditor(scriptObj, handlers = {}) {
  if (!scriptObj) return;
  const overlayEl = document.getElementById('blockly-overlay');
  const div = document.getElementById('blockly-div');
  if (!overlayEl || !div) return;

  let objects = [];
  try {
    objects = typeof handlers.getObjects === 'function' ? handlers.getObjects() || [] : [];
  } catch {
    objects = [];
  }
  setSceneObjectOptions(objects);
  const savedScript = scriptObj.userData.script || {};
  const savedBlocks = savedScript.blocks || null;
  if (savedBlocks) collectSavedDropdownIds(savedBlocks);
  editorMode = normalizeMode(savedScript);
  setJsSource(getSavedJs(savedScript) || JS_STARTER);

  if (workspace) {
    try {
      workspace.dispose();
    } catch {
      // ignore
    }
    workspace = null;
  }

  activeScript = scriptObj;
  currentHandlers = handlers;
  document.getElementById('blockly-title').textContent = scriptTitle(scriptObj);
  overlayEl.classList.add('open');
  div.innerHTML = '';

  workspace = Blockly.inject(div, {
    toolbox: getToolbox(),
    theme: Blockly.Themes.Classic,
    grid: { spacing: 20, length: 3, colour: '#ccc', snap: true },
    zoom: {
      controls: true,
      wheel: true,
      startScale: 0.9,
      minScale: 0.4,
      maxScale: 2
    },
    trashcan: true,
    move: { scrollbars: true, drag: true, wheel: true }
  });

  try {
    Blockly.serialization.workspaces.load(savedBlocks || createStarterBlocks(), workspace);
  } catch (err) {
    console.warn('Could not load script blocks:', err);
    Blockly.serialization.workspaces.load(createStarterBlocks(), workspace);
  }

  updateModeUi();
  setScriptEditorStatus('');

  document.getElementById('btn-blockly-save').onclick = handleSave;
  document.getElementById('btn-blockly-run').onclick = handleRun;
  document.getElementById('btn-blockly-close').onclick = () => closeScriptEditor();
  document.getElementById('btn-mode-blocks').onclick = () => switchMode('blocks');
  document.getElementById('btn-mode-js').onclick = () => switchMode('js');

  requestAnimationFrame(() => {
    if (workspace) Blockly.svgResize(workspace);
    if (editorMode === 'js') jsEditor?.resize(true);
  });
}

export function closeScriptEditor() {
  if (!workspace && !activeScript) return;
  const ws = workspace;
  workspace = null;
  activeScript = null;
  const handlers = currentHandlers;
  currentHandlers = null;
  try {
    ws?.dispose();
  } catch {
    // ignore
  }
  const div = document.getElementById('blockly-div');
  if (div) div.innerHTML = '';
  const overlay = document.getElementById('blockly-overlay');
  overlay?.classList.remove('open');
  overlay?.classList.remove('js-mode');
  editorMode = 'blocks';
  setScriptEditorStatus('');
  handlers?.onClose?.();
}
