const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const path = require("node:path");
const test = require("node:test");

const root = path.join(__dirname, "..");

test("library category files omit IDs and have unique name and URL keys", async () => {
  const manifest = JSON.parse(await readFile(path.join(root, "library.json"), "utf8"));
  assert.ok(Array.isArray(manifest.categories));
  assert.ok(manifest.categories.length > 0);

  const categoryNames = new Set();
  for (const file of manifest.categories) {
    assert.match(file, /^categories\/[a-z0-9-]+\/category\.json$/);
    const category = JSON.parse(await readFile(path.join(root, file), "utf8"));
    assert.equal(Object.prototype.hasOwnProperty.call(category, "id"), false);
    assert.equal(typeof category.name, "string");
    assert.ok(Array.isArray(category.bookmarks));
    const categoryName = category.name.toLocaleLowerCase();
    assert.ok(!categoryNames.has(categoryName), `duplicate category name: ${category.name}`);
    categoryNames.add(categoryName);

    const bookmarkUrls = new Set();
    for (const bookmark of category.bookmarks) {
      assert.equal(Object.prototype.hasOwnProperty.call(bookmark, "id"), false);
      assert.equal(typeof bookmark.title, "string");
      assert.equal(typeof bookmark.url, "string");
      assert.ok(!bookmarkUrls.has(bookmark.url), `duplicate bookmark URL in ${category.name}: ${bookmark.url}`);
      bookmarkUrls.add(bookmark.url);
    }
  }
});
