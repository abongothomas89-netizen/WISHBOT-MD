'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const overlayRoot = path.join(__dirname, 'runtime-overlays');
const runtimeRoot = path.resolve(process.argv[2] || '');
const runtimeIndex = path.join(runtimeRoot, 'index.js');

if (!runtimeRoot || !fs.existsSync(runtimeIndex)) {
    console.error('[WISHBOT-MD] Runtime source is missing index.js');
    process.exit(1);
}

function copyOverlay(source, destination) {
    for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
        const from = path.join(source, entry.name);
        const to = path.join(destination, entry.name);
        if (entry.isDirectory()) {
            fs.mkdirSync(to, { recursive: true });
            copyOverlay(from, to);
        } else if (entry.isFile()) {
            fs.mkdirSync(path.dirname(to), { recursive: true });
            fs.copyFileSync(from, to);
        }
    }
}

copyOverlay(overlayRoot, runtimeRoot);

const videoCommandPath = path.join(runtimeRoot, 'commands', 'music media', 'video.js');
if (!fs.existsSync(videoCommandPath)) {
    console.error('[WISHBOT-MD] Cannot locate the YouTube video command in runtime source');
    process.exit(1);
}

let videoCommandSource = fs.readFileSync(videoCommandPath, 'utf8');
const videoSearchPatchMarker = '// WISHBOT: handle failed and empty YouTube searches before download';
if (!videoCommandSource.includes(videoSearchPatchMarker)) {
    const videoSearchStart = '            let videos = [];\n            let videoUrl = searchQuery;';
    const videoSearchCatch = 'const found = await novaSearch(searchQuery, 5).catch(() => []);';
    const videoButtonSection = '            // ── Interactive buttons (button mode) ────────────────────────';
    if (!videoCommandSource.includes(videoSearchStart)
        || !videoCommandSource.includes(videoSearchCatch)
        || !videoCommandSource.includes(videoButtonSection)) {
        console.error('[WISHBOT-MD] Cannot locate the YouTube search flow in video.js');
        process.exit(1);
    }

    videoCommandSource = videoCommandSource
        .replace(videoSearchStart, [
            '            let searchFailed = false;',
            '            let videos = [];',
            '            let videoUrl = searchQuery;',
        ].join('\n'))
        .replace(videoSearchCatch, [
            'const found = await novaSearch(searchQuery, 5).catch((error) => {',
            '                    searchFailed = true;',
            '                    console.error(`❌ [VIDEO] YouTube search failed: ${error.message}`);',
            '                    return [];',
            '                });',
        ].join('\n'))
        .replace(videoButtonSection, [
            `            ${videoSearchPatchMarker}`,
            '            if (!searchQuery.match(/(youtube\\.com|youtu\\.be)/i) && videos.length === 0) {',
            '                await sock.sendMessage(jid, { react: { text: \'❌\', key: m.key } });',
            '                const message = searchFailed',
            '                    ? \'❌ YouTube search is unavailable right now. Try again later or send a public YouTube URL.\'',
            '                    : `❌ No YouTube videos found for "${searchQuery}". Try another search or provide a YouTube URL.`;',
            '                return sock.sendMessage(jid, { text: message }, { quoted: m });',
            '            }',
            '',
            videoButtonSection,
        ].join('\n'));

    fs.writeFileSync(videoCommandPath, videoCommandSource);
}

const reactOwnerPath = path.join(runtimeRoot, 'commands', 'automation', 'reactowner.js');
if (!fs.existsSync(reactOwnerPath)) {
    console.error('[WISHBOT-MD] Cannot locate the owner reaction command in runtime source');
    process.exit(1);
}

let reactOwnerSource = fs.readFileSync(reactOwnerPath, 'utf8');
const legacyConfigRead = "return supabase.getConfigSync(CONFIG_DB_KEY, { enabled: false, emoji: '🤖' });";
const migratedConfigRead = [
    'const config = supabase.getConfigSync(CONFIG_DB_KEY, { enabled: false, emoji: \'🤖\' });',
    "    if (config.emoji !== '🤖') {",
    "        config.emoji = '🤖';",
    '        supabase.setConfigSync(CONFIG_DB_KEY, config);',
    '    }',
    '    return config;',
].join('\n        ');
const previousConfigRead = [
    'const config = supabase.getConfigSync(CONFIG_DB_KEY, { enabled: false, emoji: \'🦅\' });',
    "        if (config.emoji === '🤖') {",
    "            config.emoji = '🦅';",
    '            saveConfig(config);',
    '        }',
    '        return config;',
].join('\n');
if (reactOwnerSource.includes(legacyConfigRead)) {
    reactOwnerSource = reactOwnerSource.replace(legacyConfigRead, migratedConfigRead);
} else if (reactOwnerSource.includes(previousConfigRead)) {
    reactOwnerSource = reactOwnerSource.replace(previousConfigRead, migratedConfigRead);
} else if (!reactOwnerSource.includes("emoji: '🤖'")) {
    console.error('[WISHBOT-MD] Cannot locate owner reaction default in runtime command');
    process.exit(1);
}
reactOwnerSource = reactOwnerSource
    .replaceAll("if (config.emoji === '🦅' || config.emoji === '🦊') {", "if (config.emoji !== '🤖') {")
    .replaceAll("if (config.emoji === '🦅') {", "if (config.emoji !== '🤖') {")
    .replace(/(if \(config\.emoji !== '🤖'\) \{\s*config\.emoji = '🤖';\s*)saveConfig\(config\);/, '$1supabase.setConfigSync(CONFIG_DB_KEY, config);')
    .replaceAll("return { enabled: false, emoji: '🦅' };", "return { enabled: false, emoji: '🤖' };")
    .replaceAll("return { enabled: false, emoji: '🦊' };", "return { enabled: false, emoji: '🤖' };")
    .replaceAll("return loadConfig().emoji || '🦅';", "return loadConfig().emoji || '🤖';")
    .replaceAll("return loadConfig().emoji || '🦊';", "return loadConfig().emoji || '🤖';");
fs.writeFileSync(reactOwnerPath, reactOwnerSource);

const updateCommandPath = path.join(runtimeRoot, 'commands', 'github', 'update.js');
if (!fs.existsSync(updateCommandPath)) {
    console.error('[WISHBOT-MD] Cannot locate the update command in runtime source');
    process.exit(1);
}

let updateCommandSource = fs.readFileSync(updateCommandPath, 'utf8');
const optionalUpdateRepo = "const repoRaw = (process.env.UPDATE_REPO || '').trim();";
const defaultUpdateRepo = "const repoRaw = (process.env.UPDATE_REPO || 'abongothomas89-netizen/Thomas254').trim();";
if (updateCommandSource.includes(optionalUpdateRepo)) {
    updateCommandSource = updateCommandSource.replace(optionalUpdateRepo, defaultUpdateRepo);
} else if (!updateCommandSource.includes(defaultUpdateRepo)) {
    console.error('[WISHBOT-MD] Cannot locate UPDATE_REPO source setting in update command');
    process.exit(1);
}
fs.writeFileSync(updateCommandPath, updateCommandSource);

let source = fs.readFileSync(runtimeIndex, 'utf8');
const viewOnceImport = "import { recordViewOnceMessage } from './lib/viewOnce.js';";
if (!source.includes("import { handleAutoVV } from './commands/automation/autovv.js';")) {
    if (!source.includes(viewOnceImport)) {
        console.error('[WISHBOT-MD] Cannot locate the view-once import in runtime index.js');
        process.exit(1);
    }
    source = source.replace(
        viewOnceImport,
        `${viewOnceImport}\nimport { handleAutoVV } from './commands/automation/autovv.js';`,
    );
}

if (!source.includes("import { handleAutoUrl } from './lib/autoUrl.mjs';")) {
    const autoVvImport = "import { handleAutoVV } from './commands/automation/autovv.js';";
    if (!source.includes(autoVvImport)) {
        console.error('[WISHBOT-MD] Cannot locate the auto view-once import in runtime index.js');
        process.exit(1);
    }
    source = source.replace(autoVvImport, `${autoVvImport}\nimport { handleAutoUrl } from './lib/autoUrl.mjs';`);
}

if (!source.includes('handleAutoVV(sock, msg')) {
    const recordCall = 'recordViewOnceMessage(msg);';
    if (!source.includes(recordCall)) {
        console.error('[WISHBOT-MD] Cannot locate the view-once message hook in runtime index.js');
        process.exit(1);
    }
    source = source.replace(
        recordCall,
        `${recordCall}\n            handleAutoVV(sock, msg, {\n                OWNER_JID: globalThis.OWNER_JID,\n                OWNER_NUMBER: globalThis.OWNER_NUMBER || process.env.OWNER_NUMBER,\n                store: sock.store,\n            }).catch((error) => console.error(\`[AUTOVV] handler failed: \${error?.message || error}\`));`,
    );
}

const oldAutoUrlCall = "            handleAutoUrl(sock, msg).catch((error) => console.error(`[AUTOURL] handler failed: ${error?.message || error}`));";
source = source.replace(`\n${oldAutoUrlCall}`, '');

if (!source.includes('handleAutoUrl(sock, _batchMsg')) {
    const batchLoop = "for (const _batchMsg of messages || []) { try { recordViewOnceMessage(_batchMsg); } catch {}";
    if (!source.includes(batchLoop)) {
        console.error('[WISHBOT-MD] Cannot locate the raw upsert message loop in runtime index.js');
        process.exit(1);
    }
    source = source.replace(
        batchLoop,
        `${batchLoop}\n                handleAutoUrl(sock, _batchMsg).catch((error) => console.error(\`[AUTOURL] handler failed: \${error?.message || error}\`));`,
    );
}

const historyCommandGate = 'if (!_cmdLike) continue;';
const historyAutoUrlCall = '                    handleAutoUrl(sock, _m).catch((error) => console.error(`[AUTOURL] handler failed: ${error?.message || error}`));';
if (!source.includes(historyAutoUrlCall)) {
    if (!source.includes(historyCommandGate)) {
        console.error('[WISHBOT-MD] Cannot locate the history-sync command gate in runtime index.js');
        process.exit(1);
    }
    source = source.replace(historyCommandGate, `${historyAutoUrlCall}\n                    ${historyCommandGate}`);
}

if (!source.includes('globalThis.commandsMap = commands;')) {
    const commandMap = 'const commands = new Map();';
    if (!source.includes(commandMap)) {
        console.error('[WISHBOT-MD] Cannot locate the command map in runtime index.js');
        process.exit(1);
    }
    source = source.replace(commandMap, `${commandMap}\nglobalThis.commandsMap = commands;`);
}

fs.writeFileSync(runtimeIndex, source);
const checked = spawnSync(process.execPath, ['--check', runtimeIndex], {
    cwd: runtimeRoot,
    stdio: 'inherit',
});
if (checked.error || checked.status !== 0) {
    console.error('[WISHBOT-MD] Runtime overlay syntax check failed');
    process.exit(1);
}

console.log('[WISHBOT-MD] Runtime command overlays applied');
