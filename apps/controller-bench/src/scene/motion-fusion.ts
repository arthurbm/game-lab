import type { ControllerFrame } from "@lab/controller/contract";
import { MathUtils, Quaternion, Vector3 } from "three";

const WORLD_UP = new Vector3(0, 1, 0);

/** Constantes de tempo, em segundos. */
const GRAVITY_PULL = 0.6;
const YAW_RETURN = 4;
const BIAS_LEARNING = 1.5;
/** Parado de verdade: gira menos que isto (graus/s) e sente só a gravidade. */
const STILL_RATE = 4;
const STILL_ACCEL = 0.04;

/**
 * Filtro complementar. O giroscópio dá a resposta rápida, a gravidade corrige
 * a inclinação e o giro horizontal, que nenhum sensor ancora, volta devagar
 * para a frente em vez de derivar.
 *
 * Eixos do DualShock 4 no evdev, iguais aos do modelo: x para a direita, y
 * para cima, z na direção de quem joga; repouso na mesa lê (0, 1, 0) g.
 */
export class MotionFusion {
  /** Do corpo do controle para o mundo. */
  private readonly attitude = new Quaternion();
  private readonly neutral = new Quaternion();
  private readonly bias = new Vector3();
  private lastT: number | null = null;

  private readonly step = new Quaternion();
  private readonly up = new Vector3();
  private readonly rate = new Vector3();
  private readonly right = new Vector3();

  update({ t, motion }: Pick<ControllerFrame, "t" | "motion">) {
    if (this.lastT === t) {
      return;
    }
    const elapsed = this.lastT === null ? 0 : (t - this.lastT) / 1000;
    this.lastT = t;
    const { accel, gyro } = motion;
    const magnitude = Math.hypot(accel.x, accel.y, accel.z);
    const hasGravity = magnitude > 0.5 && magnitude < 1.5;

    // Primeiro quadro, relógio reiniciado ou pausa longa: parte da gravidade.
    if (elapsed <= 0 || elapsed > 0.5) {
      if (hasGravity) {
        this.up.set(accel.x, accel.y, accel.z).normalize();
        this.attitude.setFromUnitVectors(this.up, WORLD_UP);
        this.removeYaw(1);
      }
      return;
    }

    this.rate.set(gyro.x, gyro.y, gyro.z);
    if (
      this.rate.length() < STILL_RATE &&
      Math.abs(magnitude - 1) < STILL_ACCEL
    ) {
      this.bias.lerp(this.rate, 1 - Math.exp(-elapsed / BIAS_LEARNING));
    }
    this.rate.sub(this.bias).multiplyScalar(MathUtils.DEG2RAD);

    const angle = this.rate.length() * elapsed;
    if (angle > 1e-7) {
      this.step.setFromAxisAngle(this.rate.normalize(), angle);
      this.attitude.multiply(this.step);
    }

    if (hasGravity) {
      // Sacudir o controle soma aceleração à gravidade: aí ela vale menos.
      const trust = Math.max(0, 1 - Math.abs(magnitude - 1) * 4);
      const amount = 1 - Math.exp((-elapsed * trust) / GRAVITY_PULL);
      this.up
        .set(accel.x, accel.y, accel.z)
        .normalize()
        .applyQuaternion(this.attitude);
      this.step.setFromUnitVectors(this.up, WORLD_UP);
      this.attitude.premultiply(new Quaternion().slerp(this.step, amount));
    }
    this.removeYaw(1 - Math.exp(-elapsed / YAW_RETURN));
    this.attitude.normalize();
  }

  /** A pose de agora passa a ser a posição de descanso do desenho. */
  recentre() {
    this.removeYaw(1);
    this.neutral.copy(this.attitude);
  }

  /** Rotação em relação à posição de descanso, nos eixos do controle. */
  read(into: Quaternion) {
    return into.copy(this.neutral).invert().multiply(this.attitude);
  }

  private removeYaw(amount: number) {
    this.right.set(1, 0, 0).applyQuaternion(this.attitude);
    const level = Math.hypot(this.right.x, this.right.z);
    // De lado, a frente do controle deixa de ter direção horizontal.
    if (level < 0.2) {
      return;
    }
    const yaw = Math.atan2(-this.right.z, this.right.x);
    this.step.setFromAxisAngle(WORLD_UP, -yaw * amount);
    this.attitude.premultiply(this.step);
  }
}

/** Uma fusão para a página inteira: só existe um controle. */
export const motionFusion = new MotionFusion();

export const recentreMotion = () => {
  motionFusion.recentre();
};
