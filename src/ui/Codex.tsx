import { useMemo } from 'preact/hooks';
import { BODIES, WEAPONS } from '../game/parts';
import { basePhys } from '../game/phys';
import { INSTINCTS } from '../sim/move';
import { matchup } from '../sim/rules';

const SIGN = { strong: '◆', ok: '●', weak: '◐', none: '✕' };
const WORD = { strong: 'điểm yếu', ok: 'xuyên được', weak: 'khó', none: 'vô hại' };

const REACT: [string, string][] = [
  ['Dung nham gặp nước hoặc băng', 'Hơi nước bốc lên thành sương mù. Mắt không nhìn được, mũi thính và tai vọng âm thì vẫn tìm ra.'],
  ['Hơi nóng gặp tuyết', 'Tuyết tan thành bùn. Con nặng lún xuống, con nhẹ và chân màng đi như thường.'],
  ['Băng tan', 'Mặt hồ vỡ ra. Kẻ không biết bơi rơi xuống sẽ chết đuối.'],
  ['Lửa gặp rừng và cỏ', 'Cháy lan. Thế giới khô cháy nhanh, thế giới ẩm cháy chậm.'],
  ['Điện gặp nước', 'Giật mọi thứ đang đứng trong vùng nước, kể cả quân nhà.'],
  ['Giá rét gặp nước', 'Nước đông thành băng, kẻ trên cạn đi qua được.'],
  ['Khí hậu lạ', 'Quen nóng thì cóng ở xứ lạnh, quen lạnh thì say nóng ở xứ nóng.'],
  ['Tử khí dày', 'Vết thương của kẻ lạ không chịu đông máu.'],
];

export function Codex() {
  const rows = useMemo(() => WEAPONS.map((w) => ({
    w, cells: BODIES.map((b) => matchup(
      basePhys({ body: 'b_scale', head: 'h_eye', legs: 'l_run', weapon: w.id, special: 's_regen' }),
      basePhys({ body: b.id, head: 'h_eye', legs: 'l_run', weapon: 'w_fang', special: 's_regen' }),
    )),
  })), []);
  return (
    <div class="codex">
      <p class="lead">Không có lực chiến và không có may rủi. Mỗi đòn đánh phải vượt qua ba câu hỏi.</p>
      <ol class="three">
        <li><b>Có tới được không?</b> Phải nhận ra nó, và với tới nó. Kẻ đang bay chỉ bị đánh từ xa, hoặc khi nó sà xuống.</li>
        <li><b>Có xuyên được không?</b> Nanh không thủng vỏ đá. Đuôi chùy và axit thì phá được vỏ.</li>
        <li><b>Hậu quả là gì?</b> Chảy máu, trúng độc, gãy chân, gãy cánh, mù mắt, đông cứng, chết ngạt.</li>
      </ol>
      <h3>Vũ khí gặp lớp vỏ</h3>
      <div class="scroll-x">
        <table class="matrix">
          <thead><tr><th></th>{BODIES.map((b) => <th>{b.name.replace('Thân ', '')}</th>)}</tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr><th>{r.w.name}</th>{r.cells.map((c) => <td class={`m-${c.v}`} title={c.text}><span aria-hidden="true">{SIGN[c.v]}</span> <small>{WORD[c.v]}</small></td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3>Hai thế giới phản ứng với nhau</h3>
      <dl class="react">{REACT.map(([a, b]) => <div><dt>{a}</dt><dd>{b}</dd></div>)}</dl>
      <h3>Những luật khác</h3>
      <dl class="react">
        <div><dt>Lật ngửa</dt><dd>Kẻ có vỏ nặng đang lún bùn hoặc kiệt sức sẽ bị ba kẻ địch trở lên lật ngửa, lộ bụng mềm.</dd></div>
        <div><dt>Sức lực</dt><dd>Con càng nặng càng nhanh mệt. Kẻ bay kiệt sức phải đáp xuống.</dd></div>
        <div><dt>Bầy đàn</dt><dd>Thế giới nhiều sự sống nuôi được bầy đông. Thế giới khắc nghiệt có ít con, nhưng con nào cũng lì.</dd></div>
        <div><dt>Tận thế</dt><dd>Sau gần 3 phút, đất sụp dần từ rìa vào giữa. Không ai trốn mãi được.</dd></div>
      </dl>
      <h3>Bản năng</h3>
      <dl class="react">{INSTINCTS.map((k) => <div><dt>{k.name}</dt><dd>{k.text}</dd></div>)}</dl>
    </div>
  );
}
