/** Critically damped spring, stable at any frame length. */
export class Spring {
  value: number;
  velocity = 0;

  constructor(value: number) {
    this.value = value;
  }

  step(goal: number, smoothTime: number, dt: number) {
    const omega = 2 / smoothTime;
    const x = omega * dt;
    const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const change = this.value - goal;
    const temp = (this.velocity + omega * change) * dt;
    this.velocity = (this.velocity - omega * temp) * decay;
    this.value = goal + (change + temp) * decay;
  }

  jump(goal: number) {
    this.value = goal;
    this.velocity = 0;
  }
}
