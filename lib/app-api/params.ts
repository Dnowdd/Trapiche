import { badParam } from "../api/http";
import { bool, num, oneOf, str, strArray } from "../api/write";

export class Params {
  constructor(private values: Record<string, unknown>) {}

  id(name: string) {
    const value = str(this.values, name, true)!;
    if (!value || value.length > 200) throw badParam(name, "inválido.");
    return value;
  }

  has(name: string) {
    return this.values[name] != null;
  }

  text(name: string) {
    return str(this.values, name);
  }

  requiredText(name: string) {
    return str(this.values, name, true)!;
  }

  number(name: string) {
    return num(this.values, name);
  }

  requiredNumber(name: string) {
    return num(this.values, name, true)!;
  }

  flag(name: string) {
    return bool(this.values, name);
  }

  oneOf<T extends string>(name: string, allowed: readonly T[]) {
    return oneOf(this.values, name, allowed);
  }

  requiredOneOf<T extends string>(name: string, allowed: readonly T[]) {
    return oneOf(this.values, name, allowed, true)!;
  }

  ids(name: string) {
    return strArray(this.values, name);
  }

  limit(fallback: number, max = 200) {
    const value = this.number("limit") ?? fallback;
    return Math.min(max, Math.max(1, Math.trunc(value)));
  }
}
