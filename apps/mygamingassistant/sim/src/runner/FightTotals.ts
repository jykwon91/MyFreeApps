import { StreamingIterationTotals } from '../../vendor/simforever/src/analysis/StreamingIterationTotals';
import type { TelemetryEvent } from '../../vendor/simforever/src/engine';

/** The engine's two-number-per-actor sink, plus damage taken, which a tank's survival also reads. */
export class FightTotals extends StreamingIterationTotals {
  private readonly taken = new Map<string, number>();

  override emit(event: TelemetryEvent): void {
    if (event.type === 'damage') {
      this.taken.set(event.targetId, (this.taken.get(event.targetId) ?? 0) + event.amount);
    }
    super.emit(event);
  }

  damageTakenBy(actorId: string): number {
    return this.taken.get(actorId) ?? 0;
  }
}
