// Frame pacing. A display that refreshes faster than the game draws shows its frames at uneven intervals (one refresh,
// then two, then one…), and that reads as judder however high the average. So on such a display the picture is drawn
// on every n-th refresh, n chosen so that frames come evenly at about sixty a second: every refresh at 60 Hz, every
// second one at 120 or 144, every fourth at 240. `?fps=120` in the address asks for more; `?fps=0` switches it off.
//
// The browser does not say what the display's rate is, so it is read off the refreshes themselves: the short end of
// the intervals seen lately (a busy moment only ever makes an interval longer, and a refresh that is skipped costs
// nothing, so once frames are being skipped the true rate shows).
export class Pace {
  /** target: frames a second to aim at (0: draw on every refresh) */
  constructor(target = 60) {
    this.target = target; this.goal = 1000 / (target > 0 ? target : 60);
    this.R = this.goal; this.n = 1; this.T = this.goal;      // the display's interval as far as it can be told · draw every n-th · the interval frames should come at (all ms)
    this.last = 0; this.drawn = -1e9; this.k = 0; this.hist = [];
  }
  /** Call on every refresh with its timestamp (ms). True if this refresh should be drawn. */
  tick(now) {
    const d = now - this.last; this.last = now;
    if (d > 2 && d < 70) { this.hist.push(d); if (this.hist.length > 120) this.hist.shift(); }
    if (this.hist.length >= 40 && this.k++ % 15 === 0) {
      const s = this.hist.slice().sort((a, b) => a - b), lo = s[Math.floor(s.length * 0.1)]; let sum = 0, c = 0;
      for (const x of s) { if (x > lo * 1.2) break; sum += x; c++; }
      this.R = sum / c;      // (the mean of the short ones: the display's own interval, without the lean a single low reading would give)
      const q = this.target > 0 ? this.goal / this.R : 1;
      if (Math.abs(q - this.n) > 0.65) this.n = Math.max(1, Math.round(q));      // (with some slack, so that a rate half-way between two answers does not flip between them)
      // slower than any display refreshes: that is the game falling behind, not the display, and the aim stays where it was
      this.T = this.R > this.goal * 1.25 ? this.goal : this.n * this.R;
    }
    if (this.n > 1 && now - this.drawn < (this.n - 0.5) * this.R) return false;
    this.drawn = now; return true;
  }
}
