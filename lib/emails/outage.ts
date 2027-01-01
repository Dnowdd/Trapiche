import { isRaised, raiseFlag } from "../rate-limit";

const KEY = "email-down";
const RETRY_AFTER_MS = 10 * 60_000;

export const emailDown = () => isRaised(KEY);

export const markEmailDown = () => raiseFlag(KEY, RETRY_AFTER_MS);
