import { test } from "node:test";
import assert from "node:assert/strict";
import { personGate, personCheckNote, withoutPerson } from "@dualflow/shared";
import { personLicenceOk, personNameMatches, pickPersonPhotos } from "./newsmedia";

/* ------------------------------------------------ person photos */

test("person photo gate: 2+ go, 1 warn, 0 stop (or warn with PERSON_NO_PHOTO=go); my pictures count", () => {
  assert.equal(personGate(2, 0, {}), "go");
  assert.equal(personGate(1, 1, {}), "go");
  assert.equal(personGate(1, 0, {}), "warn");
  assert.equal(personGate(0, 0, {}), "stop");
  assert.equal(personGate(0, 0, { PERSON_NO_PHOTO: "go" }), "warn");
  assert.match(personCheckNote({ person: "Kami Rita", photos: 0, mine: 0, gate: "stop" }), /No free photo of Kami Rita/);
  assert.equal(personCheckNote(null), "");
});

test("the person's name never goes to the stock sites; a clan name alone stays", () => {
  assert.equal(withoutPerson("Kami Rita Sherpa smiling in mountaineering gear", "Kami Rita Sherpa"), "smiling in mountaineering gear");
  assert.equal(withoutPerson("Kami Rita on summit", "Kami Rita Sherpa"), "on summit");
  assert.equal(withoutPerson("sherpa guide khumbu nepal", "Kami Rita Sherpa"), "sherpa guide khumbu nepal");
  assert.equal(withoutPerson("Balen Shah kathmandu", "Balen Shah"), "kathmandu");
  assert.equal(withoutPerson("everest base camp", ""), "everest base camp");
});

test("person file names: all name parts, except a clan name at the end of a 3-part name", () => {
  assert.ok(personNameMatches("File:Kami Rita 2019.jpg", "Kami Rita Sherpa"));
  assert.ok(personNameMatches("File:Kami Rita Sherpa at Lukla.jpg", "Kami Rita"));
  assert.ok(!personNameMatches("File:Sherpa guide.jpg", "Kami Rita Sherpa"));
  assert.ok(!personNameMatches("File:Pele.jpg", "Pele"));
});

test("person licences: CC BY / CC0 / PD; CC BY-SA only when turned on", () => {
  assert.ok(personLicenceOk("CC BY 4.0", false));
  assert.ok(personLicenceOk("CC0", false));
  assert.ok(personLicenceOk("Public domain", false));
  assert.ok(!personLicenceOk("CC BY-SA 4.0", false));
  assert.ok(personLicenceOk("CC BY-SA 4.0", true));
  assert.ok(!personLicenceOk("Fair use", true));
});

const page = (title: string, licence: string, width = 1200) => ({
  title,
  imageinfo: [{ thumburl: `https://upload/${title}`, descriptionurl: `https://commons/${title}`, width, height: 800, extmetadata: { LicenseShortName: { value: licence }, Artist: { value: "<a>Jane</a>" } } }],
});

test("pickPersonPhotos: right person, free licence, big enough, biggest first, skips ones we have", () => {
  const pages = [
    page("File:Kami Rita 2018.jpg", "CC BY 4.0", 1000),
    page("File:Kami Rita at base camp.jpg", "CC BY 2.0", 2000),
    page("File:Kami Rita tiny.jpg", "CC BY 4.0", 300), // too small
    page("File:Kami Rita sa.jpg", "CC BY-SA 4.0"), // share-alike: off
    page("File:Everest.jpg", "CC BY 4.0"), // not the person
    page("File:Kami Rita.svg", "CC BY 4.0"), // drawing
  ];
  const picks = pickPersonPhotos(pages, "Kami Rita Sherpa", { shareAlike: false, max: 4, skip: new Set(["https://commons/File:Kami Rita 2018.jpg"]) });
  assert.deepEqual(picks.map((p) => p.pageUrl), ["https://commons/File:Kami Rita at base camp.jpg"]);
  assert.equal(picks[0]!.credit, "Photo: Jane, CC BY 2.0, Wikimedia Commons");
  assert.equal(pickPersonPhotos(pages, "Kami Rita Sherpa", { shareAlike: true, max: 4 }).length, 3);
});
