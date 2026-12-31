import { describe, expect, it } from "vitest";
import { splitWritten, analyzePhrase } from "@/lib/syllables";
import { dictionary } from "cmu-pronouncing-dictionary";

describe("written splits keep gh, th, ch together", () => {
  it("daugh-ter, bath-room, birth-day, high-way, kit-chen", () => {
    expect(splitWritten("daughter", 2)).toEqual(["daugh", "ter"]);
    expect(splitWritten("bathroom", 2)).toEqual(["bath", "room"]);
    expect(splitWritten("birthday", 2)).toEqual(["birth", "day"]);
    expect(splitWritten("highway", 2)).toEqual(["high", "way"]);
    expect(splitWritten("kitchen", 2)).toEqual(["kit", "chen"]);
    expect(splitWritten("mother", 2)).toEqual(["mo", "ther"]);
  });
});

import { tokenize } from "@/lib/syllables";
describe("dates and No.", () => {
  it("say the month in full and the day as an ordinal", () => {
    expect(tokenize("See you Jan. 5").join(" ")).toBe("See you January fifth");
    expect(tokenize("on March 21st, 2027").join(" ")).toBe("on March twenty first twenty twenty seven");
    expect(tokenize("Sept 3 at 2 pm").join(" ")).toBe("September third at two pee em");
    expect(tokenize("Dec 31").join(" ")).toBe("December thirty first");
  });
  it("leave other numbers after a month name alone", () => {
    expect(tokenize("May 5 mg").join(" ")).toBe("May five milligrams");
    expect(tokenize("June 2026").join(" ")).toBe("June twenty twenty six");
    expect(tokenize("Jan 45").join(" ")).toBe("Jan forty five");
  });
  it('read "No." before a number as "number"', () => {
    expect(tokenize("Room No. 4").join(" ")).toBe("Room number four");
    expect(tokenize("No. I am fine").join(" ")).toBe("No I am fine");
  });
});
describe("ordinals, money, percents, decimals, am/pm, decades", () => {
  it("are sung as spoken", () => {
    expect(tokenize("Happy 80th birthday").join(" ")).toBe("Happy eightieth birthday");
    expect(tokenize("my 2nd try, 21st").join(" ")).toBe("my second try twenty first");
    expect(tokenize("I owe you $5").join(" ")).toBe("I owe you five dollars");
    expect(tokenize("50% off").join(" ")).toBe("fifty percent off");
    expect(tokenize("3.5 miles").join(" ")).toBe("three point five miles");
    expect(tokenize("1,000 thanks").join(" ")).toBe("one thousand thanks");
    expect(tokenize("at 7:30 pm").join(" ")).toBe("at seven thirty pee em");
    expect(tokenize("It is 7am").join(" ")).toBe("It is seven ay em");
    expect(tokenize("the 1990s").join(" ")).toBe("the nineteen nineties");
  });
  it("a four-digit year is sung as it is said", () => {
    expect(tokenize("I was born in 1952").join(" ")).toBe("I was born in nineteen fifty two");
    expect(tokenize("June 1905").join(" ")).toBe("June nineteen oh five");
    expect(tokenize("in 1900").join(" ")).toBe("in nineteen hundred");
    expect(tokenize("since 2003").join(" ")).toBe("since two thousand three");
    expect(tokenize("in 2000").join(" ")).toBe("in two thousand");
    expect(tokenize("Happy 2026").join(" ")).toBe("Happy twenty twenty six");
    expect(tokenize("1,500 steps").join(" ")).toBe("fifteen hundred steps");
    expect(tokenize("$1500 rent").join(" ")).toBe("one thousand five hundred dollars rent");
    expect(tokenize("1000 steps").join(" ")).toBe("one thousand steps");
    expect(tokenize("10,000 steps a day").join(" ")).toBe("ten thousand steps a day");
    expect(tokenize("I won $25,000").join(" ")).toBe("I won twenty five thousand dollars");
  });
  it("says money as it is said: a scale word comes before the currency, and euros and pounds are named", () => {
    expect(tokenize("$1.5 million").join(" ")).toBe("one point five million dollars");
    expect(tokenize("$3 million budget").join(" ")).toBe("three million dollars budget");
    expect(tokenize("€5 please").join(" ")).toBe("five euros please");
    expect(tokenize("€1 each").join(" ")).toBe("one euro each");
    expect(tokenize("£1.50").join(" ")).toBe("one pound fifty");
    expect(tokenize("only $0.99").join(" ")).toBe("only ninety nine cents");
    expect(tokenize("€0.01").join(" ")).toBe("one cent");
    expect(tokenize("£0.50").join(" ")).toBe("fifty pence");
  });
  it("keeps every word apart: cents, millions, decades, room letters, & and # (each was one unreadable word, or lost)", () => {
    expect(tokenize("It costs $1.50").join(" ")).toBe("It costs one dollar fifty");
    expect(tokenize("$12.99 each").join(" ")).toBe("twelve dollars ninety nine each");
    expect(tokenize("$5.00").join(" ")).toBe("five dollars");
    expect(tokenize("1,000,000 thanks").join(" ")).toBe("one million thanks");
    expect(tokenize("the 1800s").join(" ")).toBe("the eighteen hundreds");
    expect(tokenize("back in the '60s").join(" ")).toBe("back in the sixties");
    expect(tokenize("the 80s").join(" ")).toBe("the eighties");
    expect(tokenize("in the 1990s").join(" ")).toBe("in the nineteen nineties");
    expect(tokenize("Apt 4B please").join(" ")).toBe("Apt four B please");
    expect(tokenize("Rock & roll").join(" ")).toBe("Rock and roll");
    expect(tokenize("#1 fan").join(" ")).toBe("number one fan");
    expect(tokenize("2pm").join(" ")).toBe("two pee em");
    expect(tokenize("5th").join(" ")).toBe("fifth");
  });
});

describe("splitting a two-sound vowel pair", () => {
  it("eigh-ti-eth, Ma-ri-a", () => {
    expect(splitWritten("eightieth", 3)).toEqual(["eigh", "ti", "eth"]);
    expect(splitWritten("Maria", 3)).toEqual(["Ma", "ri", "a"]);
  });
});

describe("digit-by-digit numbers and long consonant clusters", () => {
  it("emergency and phone numbers are said digit by digit", () => {
    expect(tokenize("Call 911")).toEqual(["Call", "nine", "one", "one"]);
    expect(tokenize("Call 555-0100")).toEqual(["Call", "five", "five", "five", "zero", "one", "zero", "zero"]);
    expect(tokenize("Dial 112")).toEqual(["Dial", "one", "one", "two"]);
    expect(tokenize("Room 112")).toEqual(["Room", "one", "hundred", "twelve"]);
  });
  it("three consonants split before a possible onset", () => {
    expect(splitWritten("Grandma", 2)).toEqual(["Grand", "ma"]);
    expect(splitWritten("children", 2)).toEqual(["chil", "dren"]);
    expect(splitWritten("hundred", 2)).toEqual(["hun", "dred"]);
    expect(splitWritten("sister", 2)).toEqual(["sis", "ter"]);
  });
});

describe("phrases made only of short words", () => {
  it("raise the last word that carries meaning, not a trailing pronoun", () => {
    const D = dictionary as Record<string, string>;
    const high = (t: string) => analyzePhrase(t, D).syllables.filter((s) => s.high).map((s) => s.text);
    expect(high("I can do it")).toEqual(["do"]);
    expect(high("How are you")).toEqual(["you"]);
    expect(high("Thank you")).toEqual(["Thank"]);
  });
});

describe("short forms, fractions and units", () => {
  it("are sung as they are said", () => {
    const t = (s: string) => tokenize(s).join(" ");
    expect(t("the U.S. army")).toBe("the U S army");
    expect(t("U.S.A.")).toBe("U S A");
    expect(t("e.g. tea")).toBe("for example tea");
    expect(t("1/2 cup")).toBe("one half cup");
    expect(t("1 1/2 cups")).toBe("one and a half cups");
    expect(t("3/4")).toBe("three quarters");
    expect(t("12/25")).toBe("twelve twenty five");
    expect(t("3/4/2026")).toBe("three four twenty twenty six");
    expect(t("the 1910s, the 2000s and the 2010s")).toBe("the nineteen tens the two thousands and the twenty tens");
    expect(t("2 + 2")).toBe("two plus two");
    expect(t("-5 degrees")).toBe("minus five degrees");
    expect(t("it was -2.5 today")).toBe("it was minus two point five today");
    expect(t("9-5")).toBe("nine five");
    expect(t("Covid-19")).toBe("Covid nineteen");
    expect(t("3x a day")).toBe("three times a day");
    expect(t("5 mg")).toBe("five milligrams");
    expect(t("1 lb")).toBe("one pound");
    expect(t("50 mph")).toBe("fifty miles per hour");
    expect(t("100 °F")).toBe("one hundred degrees");
    expect(t("20 mins, 2 hrs, 1 ft, 6 ft, 8 oz")).toBe("twenty minutes two hours one foot six feet eight ounces");
    expect(t("10 a.m.")).toBe("ten ay em");
    expect(t("Apt 4B")).toBe("Apt four B");
  });
  it("sing each letter of a dotted short form high", () => {
    const D = dictionary as Record<string, string>;
    const s = analyzePhrase("the U.S. army", D).syllables;
    expect(s.map((x) => x.text)).toEqual(["the", "U", "S", "ar", "my"]);
    expect(s.filter((x) => x.high).map((x) => x.text)).toEqual(["U", "S", "ar"]);
  });
});
