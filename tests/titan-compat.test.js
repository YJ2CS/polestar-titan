'use strict';
// Titan Reforged 3.80.2 compatibility carried by the titan branch: every
// shipped TOC asks for interface 38002, metadata reads survive the client's
// C_AddOns.GetAddOnMetadata error, and Theme.OwnFont has a SetFont fallback
// when a CreateFont object lacks CopyFontObject.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { runAddon, ADDONS, ROOT } = require('./helpers/lua');

const sha256 = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');
// The same loader hash as forge-nav's pack check: display-only TOC headers
// (Title, Notes, Version and their localized forms) do not change it; the
// Interface line does.
const displayHeader = (line) => {
	if (!line.startsWith('## ')) return false;
	const key = line.slice(3).split(':', 1)[0];
	if (['Title', 'Notes', 'Version'].includes(key)) return true;
	const dash = key.indexOf('-');
	if (dash < 0) return false;
	const kind = key.slice(0, dash);
	const locale = key.slice(dash + 1);
	return (kind === 'Title' || kind === 'Notes') && /^[a-z]{2}[A-Z]{2}$/.test(locale);
};
const tocLoaderHash = (bytes) =>
	sha256(Buffer.from(Buffer.from(bytes).toString('utf8').split('\n').filter((line) => !displayHeader(line)).join('\n'), 'utf8'));

test('titan: every Polestar addon TOC requests interface 38002', () => {
	const dirs = fs
		.readdirSync(ADDONS, { withFileTypes: true })
		.filter((d) => d.isDirectory() && d.name.startsWith('Polestar') && d.name !== 'Polestar_Arcade');
	const checked = [];
	for (const d of dirs) {
		const toc = path.join(ADDONS, d.name, `${d.name}.toc`);
		assert.ok(fs.existsSync(toc), `${d.name} has a TOC`);
		const line = fs
			.readFileSync(toc, 'utf8')
			.split(/\r?\n/)
			.find((l) => l.startsWith('## Interface:'));
		assert.equal(line, '## Interface: 38002', `${d.name}.toc`);
		checked.push(d.name);
	}
	assert.ok(checked.includes('Polestar'));
	assert.ok(checked.length >= 26, `checked ${checked.length} TOCs`);
});

test('titan: Polestar_Nav PACK.json loader hashes match the 38002 TOCs', () => {
	const pack = JSON.parse(fs.readFileSync(path.join(ROOT, 'addon', 'Polestar_Nav', 'PACK.json'), 'utf8'));
	const loaders = Object.entries(pack.loaders).filter(([key]) => key.endsWith('.toc'));
	assert.ok(loaders.length >= 3, 'the three nav TOCs are pinned');
	for (const [key, want] of loaders) {
		const bytes = fs.readFileSync(path.join(ROOT, 'addon', key));
		assert.equal(tocLoaderHash(bytes), want, `${key} loader hash in PACK.json`);
	}
});

test('titan: metadata reads fall back to the global when C_AddOns.GetAddOnMetadata raises', () => {
	const [out] = runAddon({
		stubs: ['stub_world.lua'],
		before: `
function C_AddOns.GetAddOnMetadata() error("bad argument #1") end
function GetAddOnMetadata(name, field)
	if field == "Version" then return "9.8.7" end
	if field == "X-Website" then return "https://example.invalid/" end
	if field == "Author" then return "Polestar" end
end`,
		addons: ['Polestar'],
		script: `emit({
	version = Polestar.version,
	docs = Polestar.DocsURL() or false,
	author = Polestar.GetAddOnMetadata("Polestar_Skins", "Author") or false,
	missing = Polestar.GetAddOnMetadata("OtherAddon", "X-Other") or false,
})`,
	}).emitted;
	assert.deepEqual(out, {
		version: '9.8.7',
		docs: 'https://example.invalid/blob/HEAD/docs/PACKS.md',
		author: 'Polestar',
		missing: false,
	});
});

test('titan: metadata reads fall back to dev/nil when both metadata sources raise', () => {
	const [out] = runAddon({
		stubs: ['stub_world.lua'],
		before: `
function C_AddOns.GetAddOnMetadata() error("bad argument #1") end
function GetAddOnMetadata() error("bad argument #1") end`,
		addons: ['Polestar'],
		script: `emit({ version = Polestar.version, meta = Polestar.GetAddOnMetadata("Polestar", "Version") or false })`,
	}).emitted;
	assert.deepEqual(out, { version: 'dev', meta: false });
});

test('titan: Theme.OwnFont falls back to SetFont without CopyFontObject', () => {
	const [out] = runAddon({
		stubs: ['stub_world.lua'],
		before: `
local createFont = CreateFont
CreateFont = function(name)
	local font = createFont(name)
	font.CopyFontObject = nil
	return font
end`,
		addons: ['Polestar'],
		script: `
local box = CreateFrame("EditBox", nil, UIParent)
box:SetFontObject(GameFontNormal)
local ok, err = pcall(Polestar.Theme.OwnFont, box)
local path = box:GetFont()
emit({
	ok = ok,
	err = ok and "" or tostring(err),
	ownFont = box:GetFontObject() ~= GameFontNormal,
	path = path or "",
})`,
	}).emitted;
	assert.deepEqual(out, {
		ok: true,
		err: '',
		ownFont: true,
		path: 'Fonts\\FRIZQT__.TTF',
	});
});
