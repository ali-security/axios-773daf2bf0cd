import assert from 'assert';
import formDataToJSON from '../../../lib/helpers/formDataToJSON.js';

function convertFields(entries) {
  var fields = Object.create({
    append: function () {},
    toString: function () {
      return '[object FormData]';
    },
    entries: function () {
      return entries[Symbol.iterator]();
    }
  });
  fields[Symbol.iterator] = fields.entries;
  return formDataToJSON(fields);
}

describe('helpers::formDataToJSON sparse indexes', function () {
  it('does not build a huge sparse array from a large numeric index', function () {
    var result = convertFields([['a[4294967294]', 'x']]);

    assert.ok(!Array.isArray(result.a));
    assert.deepStrictEqual(JSON.parse(JSON.stringify(result)), {a: {4294967294: 'x'}});
    assert.ok(JSON.stringify(result).length < 64);
  });

  it('retains mixed indexes even when key count equals array length', function () {
    var result = convertFields([
      ['items[1]', 'second'],
      ['items[01]', 'named']
    ]);

    assert.deepStrictEqual(JSON.parse(JSON.stringify(result)), {items: {1: 'second', '01': 'named'}});
  });

  it('retains dense indexes together with non-index properties', function () {
    var result = convertFields([
      ['items[0]', 'first'],
      ['items[01]', 'named']
    ]);

    assert.deepStrictEqual(JSON.parse(JSON.stringify(result)), {
      items: {0: 'first', '01': 'named'}
    });
  });

  it('normalizes non-index properties before appending a repeated field', function () {
    var result = convertFields([
      ['items[01]', 'named'],
      ['items', 'next']
    ]);

    assert.deepStrictEqual(JSON.parse(JSON.stringify(result)), {
      items: [{'01': 'named'}, 'next']
    });
  });

  it('keeps canonical dense indexes as arrays', function () {
    var result = convertFields([
      ['items[1]', 'second'],
      ['items[0]', 'first']
    ]);

    assert.deepStrictEqual(result, {items: ['first', 'second']});
  });
});

function FormDataMock(entries) {
  this._entries = entries;
}
FormDataMock.prototype.append = function () {};
FormDataMock.prototype.toString = function () {
  return '[object FormData]';
};
FormDataMock.prototype[Symbol.iterator] = function () {
  var entries = this._entries;
  var index = 0;
  return {
    next: function () {
      return index < entries.length ? { value: entries[index++], done: false } : { done: true };
    },
  };
};
FormDataMock.prototype.entries = FormDataMock.prototype[Symbol.iterator];

describe('request input consistency', function () {
  it('keeps sparse field indexes as object keys', function () {
    [100000, 4294967294].forEach(function (index) {
      var result = formDataToJSON(new FormDataMock([['items[' + index + '][name]', 'value']]));
      assert.strictEqual(Array.isArray(result.items), false);
      assert.strictEqual(result.items[index].name, 'value');
      assert.ok(JSON.stringify(result).length < 100);
    });
  });

  it('keeps dense indexes as arrays regardless of insertion order', function () {
    var result = formDataToJSON(
      new FormDataMock([
        ['items[1]', 'second'],
        ['items[0]', 'first'],
      ])
    );
    assert.deepStrictEqual(result.items, ['first', 'second']);
  });

  it('handles repeated names after indexed fields without filling missing indexes', function () {
    var result = formDataToJSON(
      new FormDataMock([
        ['items[100000]', 'first'],
        ['items', 'second'],
      ])
    );
    assert.strictEqual(Array.isArray(result.items[0]), false);
    assert.strictEqual(result.items[0][100000], 'first');
    assert.ok(JSON.stringify(result).length < 100);
  });
});
