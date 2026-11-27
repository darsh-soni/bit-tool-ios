import { describe, expect, it } from 'vitest';
import {
  PD_W,
  PSE_W,
  budgetText,
  classOf,
  compute,
  fmtW,
  formatDevices,
  parseDevices,
  pdWatts,
  pseWatts,
  specLabel,
  standardFor,
  type Device,
} from './logic';

describe('class tables', () => {
  it('PSE output per class', () => {
    expect([...PSE_W]).toEqual([15.4, 4, 7, 15.4, 30, 45, 60, 75, 90]);
  });
  it('device-side power is always below PSE output', () => {
    PD_W.forEach((pd, c) => expect(pd).toBeLessThan(PSE_W[c]!));
  });
});

describe('specs', () => {
  it('classOf', () => {
    expect(classOf('c0')).toBe(0);
    expect(classOf('c8')).toBe(8);
    expect(classOf('af')).toBe(3);
    expect(classOf('at')).toBe(4);
    expect(classOf('bt3')).toBe(6);
    expect(classOf('bt4')).toBe(8);
    expect(classOf('w')).toBeNull();
  });
  it('watts', () => {
    expect(pseWatts({ name: '', spec: 'c2', qty: 1 })).toBe(7);
    expect(pseWatts({ name: '', spec: 'at', qty: 1 })).toBe(30);
    expect(pseWatts({ name: '', spec: 'w', watts: 12.5, qty: 1 })).toBe(12.5);
    expect(pseWatts({ name: '', spec: 'w', qty: 1 })).toBe(0);
    expect(pdWatts({ name: '', spec: 'c4', qty: 1 })).toBe(25.5);
    expect(pdWatts({ name: '', spec: 'w', watts: 5, qty: 1 })).toBeNull();
  });
  it('standardFor', () => {
    expect(standardFor({ name: '', spec: 'c0', qty: 1 })).toBe('af');
    expect(standardFor({ name: '', spec: 'c3', qty: 1 })).toBe('af');
    expect(standardFor({ name: '', spec: 'c4', qty: 1 })).toBe('at');
    expect(standardFor({ name: '', spec: 'c5', qty: 1 })).toBe('bt3');
    expect(standardFor({ name: '', spec: 'c7', qty: 1 })).toBe('bt4');
    expect(standardFor({ name: '', spec: 'w', watts: 15.4, qty: 1 })).toBe('af');
    expect(standardFor({ name: '', spec: 'w', watts: 15.5, qty: 1 })).toBe('at');
    expect(standardFor({ name: '', spec: 'w', watts: 95, qty: 1 })).toBeNull();
  });
  it('labels', () => {
    expect(specLabel({ spec: 'c4' })).toBe('Class 4');
    expect(specLabel({ spec: 'bt3' })).toBe('bt Type 3 (class 6)');
    expect(specLabel({ spec: 'w', watts: 12.5 })).toBe('12.5 W custom');
    expect(fmtW(30)).toBe('30 W');
    expect(fmtW(3.84)).toBe('3.8 W');
  });
});

const OFFICE: Device[] = [
  { name: 'AP', spec: 'c4', qty: 3 },
  { name: 'Phone', spec: 'c2', qty: 10 },
  { name: 'Camera', spec: 'w', watts: 12.5, qty: 4 },
];

describe('compute', () => {
  it('totals and headroom', () => {
    const b = compute(370, 'at', OFFICE);
    // 3×30 + 10×7 + 4×12.5 = 90 + 70 + 50
    expect(b.total).toBe(210);
    expect(b.headroom).toBe(160);
    expect(b.headroomPct).toBe(43.2);
    expect(b.usedPct).toBe(56.8);
    expect(b.devices).toBe(17);
    expect(b.status).toBe('ok');
    expect(b.warnings).toEqual([]);
    expect(b.lines.map((l) => l.total)).toEqual([90, 70, 50]);
  });
  it('exactly at budget is ok but low headroom warns', () => {
    const b = compute(210, 'at', OFFICE);
    expect(b.headroom).toBe(0);
    expect(b.status).toBe('warn');
    expect(b.warnings[0]).toMatch(/Less than 20% headroom/);
  });
  it('over budget fails', () => {
    const b = compute(200, 'at', OFFICE);
    expect(b.status).toBe('fail');
    expect(b.headroom).toBe(-10);
    expect(b.headroomPct).toBe(-5);
    expect(b.warnings[0]).toBe(
      'Over budget by 10 W. Devices may not power on or may be shut down by priority.',
    );
  });
  it('device over the port class max', () => {
    const b = compute(740, 'af', [{ name: 'AP', spec: 'c4', qty: 1 }]);
    expect(b.status).toBe('fail');
    expect(b.lines[0]!.overPort).toBe(true);
    expect(b.warnings[0]).toMatch(/AP needs 30 W per port but 802\.3af ports give at most 15\.4 W/);
    expect(b.warnings[0]).toMatch(/802\.3at \(PoE\+, Type 2\)/);
  });
  it('custom watts over 90 W', () => {
    const b = compute(740, 'bt4', [{ name: 'Display', spec: 'w', watts: 100, qty: 1 }]);
    expect(b.warnings[0]).toMatch(/more than any PoE standard/);
  });
  it('bt Type 4 port takes class 8', () => {
    const b = compute(740, 'bt4', [{ name: 'Light', spec: 'c8', qty: 2 }]);
    expect(b.status).toBe('ok');
    expect(b.total).toBe(180);
  });
  it('port count warning and zero-quantity rows', () => {
    const b = compute(1000, 'at', [...OFFICE, { name: 'Spare', spec: 'c4', qty: 0 }], {
      ports: 16,
    });
    expect(b.lines).toHaveLength(3);
    expect(b.warnings).toEqual(['17 devices but only 16 PoE ports.']);
    expect(b.status).toBe('warn');
  });
  it('no budget entered', () => {
    const b = compute(0, 'at', OFFICE);
    expect(b.headroomPct).toBe(0);
    expect(b.status).toBe('ok');
  });
  it('floating point totals stay tidy', () => {
    const b = compute(100, 'at', [{ name: 'x', spec: 'w', watts: 0.1, qty: 3 }]);
    expect(b.total).toBe(0.3);
  });
});

describe('serialise', () => {
  it('round-trips', () => {
    const s = formatDevices(OFFICE);
    expect(s).toBe('AP:c4:3,Phone:c2:10,Camera:w:12.5:4');
    expect(parseDevices(s)).toEqual(OFFICE);
  });
  it('defaults and junk', () => {
    expect(parseDevices('AP')).toEqual([{ name: 'AP', spec: 'c4', qty: 1 }]);
    expect(parseDevices('AP:bogus:2')).toEqual([{ name: 'AP', spec: 'c4', qty: 2 }]);
    expect(parseDevices('Cam:w::x')).toEqual([
      { name: 'Cam', spec: 'w', watts: undefined, qty: 0 },
    ]);
    expect(parseDevices(' ')).toEqual([]);
    expect(formatDevices([{ name: 'a,b:c', spec: 'at', qty: 1 }])).toBe('a b c:at:1');
  });
});

describe('budgetText', () => {
  it('lists devices, totals and warnings', () => {
    const text = budgetText(compute(200, 'at', OFFICE), 'at');
    expect(text.split('\n')).toEqual([
      'AP: 3 × Class 4 = 90 W',
      'Phone: 10 × Class 2 = 70 W',
      'Camera: 4 × 12.5 W custom = 50 W',
      'Total at switch: 210 W of 200 W (105%)',
      'Headroom: -10 W (-5%)',
      'Ports: 802.3at (PoE+, Type 2)',
      'Warning: Over budget by 10 W. Devices may not power on or may be shut down by priority.',
    ]);
  });
});
