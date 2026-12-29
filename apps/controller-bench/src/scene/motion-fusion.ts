import type { ControllerFrame } from "@lab/controller/contract";
import { MathUtils, Quaternion, Vector3 } from "three";

const WORLD_UP = new Vector3(0, 1, 0);

/** Time constants, in seconds. */
const GRAVITY_PULL = 0.6;
const YAW_RETURN = 4;
const BIAS_LEARNING = 1.5;
/** Truly still: turns less than this (degrees/s) and feels only gravity. */
const STILL_RATE = 4;
const STILL_ACCEL = 0.04;

/**
 * Complementary filter. The gyroscope gives the fast response, gravity corrects
 * the tilt, and the horizontal turn, which no sensor anchors, slowly returns to
 * the front instead of drifting.
 *
 * DualShock 4 axes in evdev, the same as the model's: x to the right, y up, z
 * towards the player; at rest on a table it reads (0, 1, 0) g.
 */
export class MotionFusion {
  /** From the controller's body to the world. */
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

    // First frame, restarted clock or long pause: start from gravity.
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
      // Shaking the controller adds acceleration to gravity: trust it less.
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

  /** The current pose becomes the drawing's rest position. */
  recentre() {
    this.removeYaw(1);
    this.neutral.copy(this.attitude);
  }

  /** Rotation from the rest position, in the controller's axes. */
  read(into: Quaternion) {
    return into.copy(this.neutral).invert().multiply(this.attitude);
  }

  private removeYaw(amount: number) {
    this.right.set(1, 0, 0).applyQuaternion(this.attitude);
    const level = Math.hypot(this.right.x, this.right.z);
    // On its side, the controller's front no longer has a horizontal direction.
    if (level < 0.2) {
      return;
    }
    const yaw = Math.atan2(-this.right.z, this.right.x);
    this.step.setFromAxisAngle(WORLD_UP, -yaw * amount);
    this.attitude.premultiply(this.step);
  }
}

/** One fusion for the whole page: there is only one controller. */
export const motionFusion = new MotionFusion();

export const recentreMotion = () => {
  motionFusion.recentre();
};
