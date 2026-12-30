import { describe, expect, it } from "vitest";
import {
  digitsFromValue,
  maskDigits,
  typeDate,
  valueFromDigits,
} from "@/components/reading/partial-date-input";

describe("date mask", () => {
  it("formats progressively as dd/mm/aaaa", () => {
    expect(maskDigits("12")).toBe("12");
    expect(maskDigits("120")).toBe("12/0");
    expect(maskDigits("12032")).toBe("12/03/2");
    expect(maskDigits("12032021")).toBe("12/03/2021");
  });

  it("keeps a plausible year and month/year unmasked", () => {
    expect(maskDigits("2021")).toBe("2021");
    expect(maskDigits("032021")).toBe("03/2021");
  });

  it("produces partial ISO values only when complete and valid", () => {
    expect(valueFromDigits("")).toBe("");
    expect(valueFromDigits("2021")).toBe("2021");
    expect(valueFromDigits("032021")).toBe("2021-03");
    expect(valueFromDigits("12032021")).toBe("2021-03-12");
    expect(valueFromDigits("1203")).toBeNull();
    expect(valueFromDigits("29022023")).toBeNull();
    expect(valueFromDigits("29022024")).toBe("2024-02-29");
  });

  it("has no value before 1900", () => {
    expect(valueFromDigits("1899")).toBeNull();
    expect(valueFromDigits("31121899")).toBeNull();
    expect(valueFromDigits("1900")).toBe("1900");
    expect(valueFromDigits("01011900")).toBe("1900-01-01");
  });

  it("restores digits from a stored value", () => {
    expect(digitsFromValue("2021-03-12")).toBe("12032021");
    expect(maskDigits(digitsFromValue("2021-03"))).toBe("03/2021");
  });
});

describe("typing a date", () => {
  const type = (keys: string) => {
    let digits = "";
    let refused = "";
    for (const key of keys)
      ({ digits, refused } = typeDate(maskDigits(digits) + key, digits));
    return { text: maskDigits(digits), refused };
  };

  it("keeps days, months and years that do not exist out of the field", () => {
    expect(type("32")).toEqual({ text: "3", refused: "O dia vai de 1 a 31." });
    expect(type("00").text).toBe("0");
    expect(type("3113")).toEqual({
      text: "31/1",
      refused: "O mês vai de 1 a 12.",
    });
    expect(type("120318")).toEqual({
      text: "12/03/1",
      refused: "O ano começa em 1900.",
    });
    expect(type("120322").text).toBe("12/03/2");
  });

  it("still takes a full date, a month or just a year", () => {
    expect(type("31122021").text).toBe("31/12/2021");
    expect(type("31/12/2021").text).toBe("31/12/2021");
    expect(type("122021").text).toBe("12/2021");
    expect(type("032021").text).toBe("03/2021");
    expect(type("2021").text).toBe("2021");
    expect(type("20122021").text).toBe("20/12/2021");
    expect(type("1999").text).toBe("1999");
  });

  it("fills in the zero of a one-digit day or month", () => {
    expect(type("4").text).toBe("04");
    expect(type("4/3/2021").text).toBe("04/03/2021");
    expect(type("1/2/2021").text).toBe("01/02/2021");
  });

  it("reaches every real date by typing its digits", () => {
    for (let t = Date.UTC(1900, 0, 1); t <= Date.UTC(2030, 0, 1); t += 864e5) {
      const [y, m, d] = new Date(t).toISOString().slice(0, 10).split("-");
      if (type(`${d}${m}${y}`).text !== `${d}/${m}/${y}`)
        throw new Error(`cannot type ${d}/${m}/${y}`);
    }
  });

  it("never blocks erasing or fixing what is already there", () => {
    expect(typeDate("12/03/202", "12032021").digits).toBe("1203202");
    expect(typeDate("", "12032021").digits).toBe("");
    expect(typeDate("12/3/2021", "12032021").digits).toBe("12032021");
    expect(typeDate("42/03/1850", "42031850").refused).toBe("");
    expect(typeDate("99", "").digits).toBe("");
  });
});
