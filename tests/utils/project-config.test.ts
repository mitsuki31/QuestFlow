import { test } from "node:test";
import assert from "node:assert";
import type { ProjectConfig } from "project-config";
import { parseProjectConfig } from "#/utils/project-config";

const validFixture = `
[Project]
Name = QuestFlow
Version = 1.2.3
Url = https://github.com/example/questflow
Description = A quest automation extension

[Author]
Name = Example Author
Github = https://github.com/example

[License]
Identifier = GPL-3.0-only
File = LICENSE

[Repository]
Owner = example
Name = questflow
DefaultBranch = master
`.trim();

test("parseProjectConfig parses a valid PROJECT.ini into typed sections", () => {
  const config: ProjectConfig = parseProjectConfig(validFixture);
  assert.equal(config.Project.name, "QuestFlow");
  assert.equal(config.Project.version, "1.2.3");
  assert.equal(config.Project.url, "https://github.com/example/questflow");
  assert.equal(config.Project.description, "A quest automation extension");
  assert.equal(config.Author.name, "Example Author");
  assert.equal(config.Author.github, "https://github.com/example");
  assert.equal(config.License.identifier, "GPL-3.0-only");
  assert.equal(config.License.file, "LICENSE");
  assert.equal(config.Repository.owner, "example");
  assert.equal(config.Repository.name, "questflow");
  assert.equal(config.Repository.defaultBranch, "master");
});

test("parseProjectConfig trims whitespace", () => {
  const config = parseProjectConfig(`
[Project]
  Name   =   QuestFlow  
Version = 1.2.3
  Url = https://github.com/example/questflow  
Description = test
[Author]
Name = Author
Github = https://github.com/example
[License]
Identifier = GPL-3.0-only
File = LICENSE
[Repository]
Owner = example
Name = questflow
DefaultBranch = master
`.trim());
  assert.equal(config.Project.name, "QuestFlow");
  assert.equal(config.Project.url, "https://github.com/example/questflow");
});

test("parseProjectConfig throws when a required key is missing", () => {
  const source = validFixture.replace(/Name = QuestFlow/, "");
  assert.throws(() => parseProjectConfig(source), /Missing or invalid configuration/);
});

test("parseProjectConfig throws URIError for an invalid URL", () => {
  const source = validFixture.replace("Url = https://github.com/example/questflow", "Url = not a url");
  assert.throws(() => parseProjectConfig(source), URIError);
});

test("parseProjectConfig throws URIError for an http URL", () => {
  const source = validFixture.replace("Url = https://github.com/example/questflow", "Url = http://github.com/example/questflow");
  assert.throws(() => parseProjectConfig(source), URIError);
});
