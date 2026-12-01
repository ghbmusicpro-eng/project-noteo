import { describe, it, expect } from 'vitest';
import { parseMusicXml } from '../src/core/musicxml-import';

const xml = `<?xml version="1.0"?><score-partwise><part-list><score-part id="P1"><part-name>P</part-name></score-part></part-list>
<part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
<direction><direction-type><dynamics><ff/></dynamics></direction-type></direction>
<note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type><notations><articulations><staccato/></articulations></notations></note>
<direction><direction-type><dynamics><pp/></dynamics></direction-type></direction>
<note><pitch><step>D</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note>
<note><pitch><step>E</step><octave>4</octave></pitch><duration>2</duration><type>half</type></note></measure></part></score-partwise>`;

describe('dynamics and articulations import', () => {
  it('reads ff/pp as velocity and staccato as shortened', () => {
    const p = parseMusicXml(xml);
    const [a, b, c] = p.notes;
    expect(a.vel).toBeGreaterThan(0.78) // ff on the balanced scale (0.82);
    expect(a.stac).toBe(true);
    expect(b.vel).toBeLessThan(0.4);
    expect(b.stac).toBe(false);
    expect(c.vel).toBeLessThan(0.4);
  });
});

describe('articulations, hairpins, tempo words', () => {
  const mk = (extra: string, notes: string) => `<?xml version="1.0"?><score-partwise><part-list><score-part id="P1"><part-name>P</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>${extra}${notes}</measure></part></score-partwise>`;
  const n = (step: string, art = '', dur = 1) => `<note><pitch><step>${step}</step><octave>4</octave></pitch><duration>${dur}</duration><type>quarter</type>${art ? `<notations><articulations>${art}</articulations></notations>` : ''}</note>`;
  it('staccatissimo is shorter than staccato, portato in between, tenuto full', () => {
    const p = parseMusicXml(mk('', n('C', '<staccatissimo/>') + n('D', '<staccato/>') + n('E', '<staccato/><tenuto/>') + n('F', '<tenuto/>')));
    expect(p.notes.map((x) => x.len)).toEqual([0.25, 0.5, 0.75, 1]);
  });
  it('crescendo hairpin raises velocity across its span', () => {
    const wedge = (t: string) => `<direction><direction-type><wedge type="${t}"/></direction-type></direction>`;
    const p = parseMusicXml(mk('', wedge('crescendo') + n('C') + n('D') + n('E') + wedge('stop') + n('F')));
    expect(p.notes[2].vel!).toBeGreaterThan(p.notes[0].vel!);
  });
  it('reads Italian tempo words when there is no metronome mark', () => {
    const p = parseMusicXml(mk('<direction><direction-type><words>Andante</words></direction-type></direction>', n('C')));
    expect(p.bpm).toBe(76);
  });
});
