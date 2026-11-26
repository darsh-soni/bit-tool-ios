import { describe, expect, it } from 'vitest';
import {
  buildManifest,
  csvField,
  fileStem,
  fitWithin,
  hasContent,
  manifestJson,
  nextBoxName,
  toCsv,
  toText,
  type BoxLike,
} from './logic';

const BOXES: BoxLike[] = [
  {
    name: 'Box 1',
    items: [
      { model: 'AP-200', serial: 'SN-0001', mac: '00:00:5e:00:53:01', notes: '' },
      { model: 'Switch 24, PoE', serial: 'SN-0002', notes: 'Rack "B"\nshelf 2' },
    ],
  },
  { name: 'Box 2', items: [{ model: 'UPS', serial: ' SN-0003 ' }] },
];

describe('csvField', () => {
  it('leaves plain values unquoted', () => {
    expect(csvField('SN-0001')).toBe('SN-0001');
    expect(csvField('')).toBe('');
    expect(csvField(undefined)).toBe('');
  });

  it('quotes commas, quotes and line breaks, doubling quotes', () => {
    expect(csvField('a,b')).toBe('"a,b"');
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
    expect(csvField('line1\nline2')).toBe('"line1\nline2"');
    expect(csvField('cr\rlf')).toBe('"cr\rlf"');
  });

  it('quotes edge whitespace', () => {
    expect(csvField(' x')).toBe('" x"');
    expect(csvField('x ')).toBe('"x "');
  });

  it('neutralises formula starters', () => {
    expect(csvField('=1+1')).toBe("'=1+1");
    expect(csvField('+44')).toBe("'+44");
    expect(csvField('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(csvField('-5')).toBe('-5');
  });
});

describe('toCsv', () => {
  it('writes a header and one CRLF row per item', () => {
    const csv = toCsv(BOXES);
    expect(csv).toBe(
      [
        'Box,Model,Serial,MAC,Notes',
        'Box 1,AP-200,SN-0001,00:00:5e:00:53:01,',
        'Box 1,"Switch 24, PoE",SN-0002,,"Rack ""B""\nshelf 2"',
        'Box 2,UPS,SN-0003,,',
        '',
      ].join('\r\n'),
    );
  });

  it('is just the header for no items', () => {
    expect(toCsv([])).toBe('Box,Model,Serial,MAC,Notes\r\n');
  });
});

describe('buildManifest', () => {
  it('has exactly the agreed shape, omitting empty mac/notes', () => {
    const m = buildManifest(' Ticket 12345 ', BOXES);
    expect(m).toEqual({
      shipment: 'Ticket 12345',
      boxes: [
        {
          name: 'Box 1',
          items: [
            { model: 'AP-200', serial: 'SN-0001', mac: '00:00:5e:00:53:01' },
            { model: 'Switch 24, PoE', serial: 'SN-0002', notes: 'Rack "B"\nshelf 2' },
          ],
        },
        { name: 'Box 2', items: [{ model: 'UPS', serial: 'SN-0003' }] },
      ],
    });
    expect(Object.keys(m)).toEqual(['shipment', 'boxes']);
    expect(Object.keys(m.boxes[0]!.items[0]!)).toEqual(['model', 'serial', 'mac']);
  });

  it('serialises as pretty JSON that round-trips', () => {
    const m = buildManifest('S', BOXES);
    const json = manifestJson(m);
    expect(json.endsWith('\n')).toBe(true);
    expect(JSON.parse(json)).toEqual(m);
  });
});

describe('toText', () => {
  it('lists boxes and items readably', () => {
    expect(toText('Ticket 12345', BOXES)).toBe(
      [
        'Shipment: Ticket 12345',
        '2 boxes, 3 items',
        '',
        'Box 1 (2)',
        '1. AP-200 · S/N SN-0001 · MAC 00:00:5e:00:53:01',
        '2. Switch 24, PoE · S/N SN-0002 (Rack "B"; shelf 2)',
        '',
        'Box 2 (1)',
        '1. UPS · S/N SN-0003',
      ].join('\n'),
    );
  });

  it('handles singulars, no shipment and missing fields', () => {
    expect(toText('', [{ name: 'Site visit', items: [{ model: '', serial: '' }] }])).toBe(
      ['1 box, 1 item', '', 'Site visit (1)', '1. Item · S/N -'].join('\n'),
    );
  });
});

describe('helpers', () => {
  it('fileStem makes safe names', () => {
    expect(fileStem('Box 1 / Site')).toBe('box-1-site');
    expect(fileStem('Café ✓')).toBe('cafe');
    expect(fileStem('***')).toBe('serials');
  });

  it('fitWithin keeps aspect and never upscales', () => {
    expect(fitWithin(4032, 3024, 1280)).toEqual({ width: 1280, height: 960 });
    expect(fitWithin(3024, 4032, 1280)).toEqual({ width: 960, height: 1280 });
    expect(fitWithin(800, 600, 1280)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(0, 600, 1280)).toEqual({ width: 0, height: 0 });
  });

  it('nextBoxName counts up from existing boxes', () => {
    expect(nextBoxName([])).toBe('Box 1');
    expect(nextBoxName(['Box 1', 'box 4', 'Site visit'])).toBe('Box 5');
  });

  it('hasContent ignores whitespace-only items', () => {
    expect(hasContent({ serial: ' ', model: '' })).toBe(false);
    expect(hasContent({ serial: '', model: '', notes: 'x' })).toBe(true);
  });
});
