// Custom games and the daily challenge: the form, one painting by its rules, and the result.
import type { Host } from './campaign-ui';
import { customHtml, customResultHtml, dailyHtml, dailyResultHtml, num, plural } from './cards';
import { marksOn, partsOf, type Art } from './core/campaign';
import { ALL_BOSSES, boardLayout, customLevels, fromQuery, PLAIN, SPLITS, toQuery, type Custom } from './core/custom';
import { daily, dayKey, dayNumber, logDaily } from './core/daily';
import { curio } from './core/items';
import { SUBJECTS } from './core/marks';
import { Round, type LevelEnd } from './core/round';
import { BOOSTER_SLOTS, Run } from './core/run';
import { extrasFor } from './twists-ui';
import { rulesHtml } from './lessons';
import { levelOver, paintingOver, snapshot } from './levels';
import { themeOf } from './view/finale';
import { stageWall } from './view/gallery-wall';
import { CUSTOM, dailyLog, gallery, hang, keepDaily, store, stored, twists } from './store';
import { loadImage, preparePicture, type Picture } from './view/picture';

const $ = (id: string) => document.getElementById(id)!;

export class CustomUi {
  private readonly host: Host;
  private setup: Custom = PLAIN;
  private round: Round | null = null;
  private picture: Picture | null = null;
  private art: Art | null = null;
  /** The day whose challenge is played, or null in a custom game. */
  private day: string | null = null;

  constructor(host: Host) { this.host = host; }

  /** The last setup, unless one is given. */
  form(c: Custom = fromQuery(new URLSearchParams(String(stored<unknown>(CUSTOM, ''))))): void {
    this.day = null;
    document.body.classList.add('title');
    this.host.card(customHtml(c, this.host.art));
    $('home').onclick = () => { this.keep(this.read()); this.host.title(); };
    $('plain').onclick = () => this.form(PLAIN);
    $('copy').onclick = () => void this.copy(location.origin + location.pathname + toQuery(this.read()));
    $('go').onclick = () => this.play(this.read());
    $('card').onkeydown = (e) => { if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') this.play(this.read()); };
    $('go').focus();
  }
  private read(): Custom {
    const all = (name: string) => [...$('card').querySelectorAll<HTMLInputElement | HTMLSelectElement>(`[name=${name}]`)].map((x) => x.value).filter(Boolean).join();
    const q = new URLSearchParams(['art', 'board', 'levels', 'secs', 'goal', 'boss', 'cut', 'alike', 'seed'].map((k) => [k, all(k)]));
    q.set('curios', all('curio'));
    q.set('boosters', all('booster'));
    return fromQuery(q);
  }
  private keep(c: Custom): void { this.setup = c; store(CUSTOM, toQuery(c)); }
  private async copy(text: string): Promise<void> {
    const done = await navigator.clipboard.writeText(text).then(() => true, () => false);
    const b = document.getElementById('copy');
    if (b) b.textContent = done ? 'Copied!' : 'Copying is blocked here';
  }

  play(c: Custom): void { this.day = null; this.keep(c); this.host.once(() => this.paint()); }

  /** The challenge of a day: today's, unless one is given. */
  dailyForm(day = dayKey(new Date())): void {
    const { host } = this;
    document.body.classList.add('title');
    const { c, art } = this.challenge(day);
    host.card(dailyHtml(c, art, dailyLog(day), dateName(day)));
    $('home').onclick = () => host.title();
    $('go').onclick = () => this.playDaily(day);
    $('go').focus();
  }
  playDaily(day = dayKey(new Date())): void {
    this.day = day;
    this.setup = this.challenge(day).c;
    this.host.once(() => this.paint());
  }
  private challenge(day: string): { c: Custom; art: Art } {
    const c = daily(day, this.host.art);
    return { c, art: this.host.art.find((a) => a.id === c.art)! };
  }

  private async paint(): Promise<void> {
    const c = this.setup, { host } = this, layout = boardLayout(c.board)!, { rows, cols } = layout;
    const seed = c.seed ?? Math.floor(Math.random() * 2 ** 31);
    // Any painting, but one that suits the curios.
    const needs = SUBJECTS.filter((s) => c.curios.some((id) => curio(id).subject === s));
    const fit = host.art.filter((a) => needs.every((s) => a.marks[s]?.length)), from = fit.length ? fit : host.art;
    const art = host.art.find((a) => a.id === c.art) ?? from[(Math.imul(seed, 0x9e3779b1) >>> 0) % from.length]!;
    const plain = preparePicture(await loadImage(host.base + art.file), rows, cols), boss = ALL_BOSSES.find((b) => b.id === c.boss);
    const run = new Run(seed, host.art.length);
    run.coins = 0;
    run.curios = [...c.curios];
    run.boosters = [...c.boosters];
    // Ideas on trial come to custom games, not to the daily challenge, which is the same for everyone.
    const on = this.day ? new Set<never>() : twists(), marks = marksOn(art, layout);
    const board = { art: host.art, base: host.base, info: art, picture: plain, layout, parts: partsOf(art, layout), cutSeed: seed, cut: c.cut };
    const extra = await extrasFor(on, board), picture = extra.picture;
    const levels = customLevels(c, layout, picture.colors, seed);
    if (boss?.rules.forgeries && run.boosters.length < BOOSTER_SLOTS && !run.boosters.includes('loupe')) run.boosters.push('loupe');
    const round = new Round({
      board: { rows, cols, seed, looks: picture.looks, layout, marks, cut: c.cut }, ...extra.spec,
      time: 0, target: c.goal || Infinity, curios: run.curios, alike: c.alike, boss: boss?.id ?? null, memo: run.memo, levels,
      settle: !this.day, // a daily challenge goes on, for a better score
    });
    Object.assign(this, { round, picture, art });
    host.show(run, 'custom');
    const level = () => (levels.length > 1 ? `Level ${round.level + 1} of ${levels.length}` : '');
    host.begin({
      round, run, info: art, picture, sketch: 0.45, name: boss?.name ?? (this.day ? 'Daily' : 'Custom'), boss: !!boss, clockless: !c.secs,
      note: () => [level() || SPLITS[0]![1], boss?.text].filter(Boolean).join('\n'),
      rules: () => (boss ? rulesHtml(boss.rules, boss.by) : ''),
      aim: () => `<p>${c.goal ? `Reach <b>${num(c.goal)}</b> points. ${num(round.score)} so far.` : 'Place every piece.'}${c.secs ? '' : ' There is no clock.'}</p>`,
    });
    host.banner(level() || art.title, [c.goal ? `Goal ${num(c.goal)}` : plural(layout.cells.length, 'piece'), c.secs ? 'The clock starts with your first piece' : 'No clock'].join('\n'), 2.4, true);
  }

  onLevel(e: LevelEnd): void { levelOver(this.host, this.round!, e, () => ''); }

  onEnd(): void {
    const { host } = this, r = this.round!, { day } = this;
    host.stop();
    paintingOver(host, r, this.art!, () => {
      if (this.round !== r) return;
      const met = Number.isFinite(r.spec.target) ? r.targetHit : !r.patched.length;
      const best = day ? this.logged(day, r.score, met) : false, hung = day && met && day === dayKey(new Date()) ? this.hangDaily(this.art!.id, !r.patched.length) : '';
      host.view.after(0.3, () => {
        if (day) return this.dailyOver(day, met, best, hung);
        host.card(customResultHtml(r, this.art!, snapshot(this.picture!, r), met));
        stageWall();
        $('home').onclick = () => host.title();
        $('change').onclick = () => this.form(this.setup);
        $('go').onclick = () => this.play(this.setup);
        $('go').focus();
      });
    }, { theme: themeOf(this.art!.tags ?? []), fireworks: r.spec.boss ? 1 : 0 });
  }
  /** Keeps the result when the day is today's; true for the best one so far. */
  private logged(day: string, score: number, met: boolean): boolean {
    const log = dailyLog(day);
    if (day === dayKey(new Date())) keepDaily(logDaily(log, score, met));
    return score > log.best;
  }
  /** A daily painting whose goal is reached hangs in the gallery, as a campaign painting does: what to say of it. */
  private hangDaily(id: string, gold: boolean): string {
    const was = gallery()[id];
    hang(id, gold ? 'gold' : 'patched');
    return !was ? `Hung in your gallery${gold ? ', in gold' : ''}: it counts toward your paintbox points.` : was !== 'gold' && gold ? 'Now in gold in your gallery.' : 'It already hangs in your gallery.';
  }
  private dailyOver(day: string, met: boolean, best: boolean, hung = ''): void {
    const { host } = this, r = this.round!, date = dateName(day);
    host.card(dailyResultHtml(r, this.art!, snapshot(this.picture!, r), met, dailyLog(day), date, best, hung));
    stageWall();
    $('home').onclick = () => host.title();
    $('copy').onclick = () => void this.copy(`Interlock daily challenge, ${date}: ${num(r.score)} of ${num(r.spec.target)}${met ? ', goal reached' : ''}\n${location.origin}${location.pathname}?mode=daily`);
    $('go').onclick = () => this.playDaily(day);
    $('go').focus();
  }
}
const dateName = (day: string): string => new Date(dayNumber(day)! * 864e5).toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
