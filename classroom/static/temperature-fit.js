'use strict';

// 共用结果栏里的图例。单列线性回归按温度画预测直线，保留每一条验证记录的实际横坐标。
function temperatureLessonPlot(r) {
  if (r?.model !== 'LinearRegression' || !Array.isArray(r.features) ||
      r.features.length !== 1 || r.features[0] !== 'temperature_C') return '';
  const points = r.points;
  if (!Array.isArray(points) || points.length < 2 ||
      !points.every(p => p && [p.temp, p.pred, p.y].every(Number.isFinite))) return '';

  // 只排序温度列表，数据表和散点提示始终使用原始记录序号。
  const temperatures = [...new Set(points.map(p => p.temp))].sort((a, b) => a - b);
  if (temperatures.length < 2) return '';
  const first = points.find(p => p.temp === temperatures[0]);
  const last = points.find(p => p.temp === temperatures.at(-1));
  const span = last.temp - first.temp;
  const values = points.flatMap(p => [p.y, p.pred]);
  const min = Math.min(...values), max = Math.max(...values);
  const step = (max - min || 1) / 5;
  const unit = 10 ** Math.floor(Math.log10(step));
  const tick = [1, 2, 2.5, 5, 10].find(v => v * unit >= step) * unit;
  const low = Math.floor(min / tick) * tick;
  const high = Math.max(low + tick, Math.ceil(max / tick) * tick);
  if (![low, high, span].every(Number.isFinite)) return '';
  const W = 484, H = 226, left = 40, right = W - 24, top = 12, bottom = H - 32;
  const x = t => left + (t - first.temp) / span * (right - left);
  const y = v => bottom - (v - low) / (high - low) * (bottom - top);
  const label = v => Number(v.toPrecision(5));
  const grid = [];
  for (let i = 0; i <= Math.round((high - low) / tick); i++) {
    const v = low + i * tick;
    grid.push(`<line x1="${left}" x2="${right}" y1="${y(v)}" y2="${y(v)}" class="tempGrid"/>
      <text x="${left - 10}" y="${y(v) + 4}" text-anchor="end">${label(v)}</text>`);
  }
  const ticks = temperatures.length <= 6 ? temperatures :
    Array.from({length: 5}, (_, i) => first.temp + i * span / 4);
  for (const t of ticks) {
    grid.push(`<line x1="${x(t)}" x2="${x(t)}" y1="${top}" y2="${bottom}" class="tempGuide"/>
      <text x="${x(t)}" y="${H - 9}" text-anchor="middle">${label(t)}</text>`);
  }

  // 直接使用本轮预测两端的值。不要用验证答案拟合或按记录顺序连线。
  const line = `<line class="tempFitLine" x1="${x(first.temp)}" y1="${y(first.pred)}"
      x2="${x(last.temp)}" y2="${y(last.pred)}"/>`;
  const dots = points.map((p, i) =>
    `<circle cx="${x(p.temp)}" cy="${y(p.y)}" r="3.8">
      <title>第 ${i + 1} 条验证记录 · ${p.temp} ℃&#10;记录 ${p.y.toFixed(3)} wt%　预测 ${p.pred.toFixed(3)} wt%&#10;绝对误差 ${Math.abs(p.y - p.pred).toFixed(3)} 个百分点</title>
    </circle>`).join('');
  const middle = temperatures[Math.floor(temperatures.length / 2)];
  const repeated = points.filter(p => p.temp === middle);
  const caption = repeated.length > 1 ?
    `${middle} ℃ 有 ${repeated.length} 条记录。原料、配比等条件可能不同，油产率也会不同。模型只看温度，给它们的预测都是 ${repeated[0].pred.toFixed(3)} wt%。` :
    '青点表示各次实验的油产率。橙线表示模型根据温度给出的预测。';
  return `<figure class="temperatureLesson">
    <svg class="plot" viewBox="0 0 ${W} ${H}" role="img"
      aria-label="横轴为反应温度，纵轴为油产率。青点为 ${points.length} 条验证记录，橙线为线性回归的预测。">
      ${grid.join('')}${line}${dots}
    </svg>
    <div class="axis">反应温度（℃）</div>
    <figcaption>${caption}</figcaption>
  </figure>`;
}
