import { extension_settings, saveMetadataDebounced } from '../../../extensions.js';
import { eventSource, event_types } from '../../../events.js';
import { saveSettingsDebounced } from '../../../../script.js';

const EXT_NAME = 'mood';
// The extension's own folder, whatever it's called (installing from GitHub names it "st-mood").
const EXT_BASE = new URL('.', import.meta.url).pathname;

const DEFAULT_MOODS = [
    { label: 'delighted',   emoji: '✨', title: 'Delighted'   },
    { label: 'pleased',     emoji: '🎭', title: 'Pleased'     },
    { label: 'amused',      emoji: '😏', title: 'Amused'      },
    { label: 'intrigued',   emoji: '🔍', title: 'Intrigued'   },
    { label: 'excited',     emoji: '⚡', title: 'Excited'     },
    { label: 'neutral',     emoji: '🎙️', title: 'Neutral'     },
    { label: 'thoughtful',  emoji: '🤔', title: 'Thoughtful'  },
    { label: 'concerned',   emoji: '😟', title: 'Concerned'   },
    { label: 'annoyed',     emoji: '😤', title: 'Annoyed'     },
    { label: 'displeased',  emoji: '😠', title: 'Displeased'  },
];

const DEFAULT_SETTINGS = {
    enabled: true,
    defaultMood: 'neutral',
    iconScale: 1.0,
    nameScale: 1.0,
    moods: DEFAULT_MOODS,
    instruction: `[At the very end of your response, on a new line, include your current emotional state as a hidden tag in this exact format: [MOOD:label] — choosing one label from this list: {mood_list}. Pick whichever fits best. This tag will be stripped from display and never shown to {{user}}.]`,
};

let currentMood = 'neutral';

function getCtx() { return SillyTavern.getContext(); }
function settings() { return extension_settings[EXT_NAME]; }

function loadSettings() {
    const { lodash } = SillyTavern.libs;
    extension_settings[EXT_NAME] = lodash.merge(
        structuredClone(DEFAULT_SETTINGS),
        extension_settings[EXT_NAME],
    );
}

function applyScale(iconScale, nameScale) {
    let el = document.getElementById('mood-scale-style');
    if (!el) {
        el = document.createElement('style');
        el.id = 'mood-scale-style';
        document.head.appendChild(el);
    }
    el.textContent = `
        .mood-emoji { font-size: ${(1.0 * iconScale).toFixed(3)}em !important; }
        .mood-img   { width: ${(22 * iconScale).toFixed(1)}px !important; height: ${(22 * iconScale).toFixed(1)}px !important; }
        .mood-name  { font-size: ${(0.85 * nameScale).toFixed(3)}em !important; }
    `;
}

function moodList() {
    return settings().moods.map(m => m.label).join(', ');
}

function getMoodEmoji(label) {
    const m = settings().moods.find(m => m.label === label?.toLowerCase());
    return m ?? settings().moods.find(m => m.label === settings().defaultMood) ?? DEFAULT_MOODS[5];
}

// ── Mood tracking ─────────────────────────────────────────────────────────────

function setCurrentMood(label) {
    const normalized = label?.toLowerCase().trim();
    const valid = settings().moods.find(m => m.label === normalized);
    currentMood = valid ? normalized : settings().defaultMood;

    const ctx = getCtx();
    ctx.chatMetadata[EXT_NAME] = Object.assign({}, ctx.chatMetadata[EXT_NAME], {
        currentMood,
    });
    saveMetadataDebounced();
}

function loadCurrentMood() {
    const ctx = getCtx();
    const saved = ctx.chatMetadata[EXT_NAME]?.currentMood;
    currentMood = saved ?? settings().defaultMood;
}

// ── Message processing ────────────────────────────────────────────────────────

function processMessage(messageId) {
    const s = settings();
    if (!s.enabled) return;

    const ctx = getCtx();
    const msg = ctx.chat[messageId];
    if (!msg || msg.is_user || msg.is_system) return;

    const match = msg.mes.match(/\[MOOD:([^\]]+)\]/i);

    if (match) {
        const detected = match[1].toLowerCase().trim();
        // Strip the tag (and any surrounding whitespace/newlines) from display
        msg.mes = msg.mes.replace(/\n?\s*\[MOOD:[^\]]+\]\s*/gi, '').trimEnd();
        setCurrentMood(detected);
        msg.extra = Object.assign({}, msg.extra, { mood: currentMood });
        ctx.updateMessageBlock?.(messageId, msg);
        // Strip from the rendered DOM directly as fallback if updateMessageBlock isn't available
        const textEl = document.querySelector(`#chat .mes[mesid="${messageId}"] .mes_text`);
        if (textEl) textEl.innerHTML = textEl.innerHTML.replace(/\s*\[MOOD:[^\]]+\]\s*/gi, '');
        ctx.saveChat?.();
    } else {
        // No tag — carry forward the current mood
        if (!msg.extra?.mood) {
            msg.extra = Object.assign({}, msg.extra, { mood: currentMood });
            ctx.saveChat?.();
        }
    }

    injectMoodIcon(messageId);
}

// ── DOM injection ─────────────────────────────────────────────────────────────

function injectMoodIcon(messageId) {
    const s = settings();
    if (!s.enabled) return;

    const ctx = getCtx();
    const msg = ctx.chat[messageId];
    if (!msg || msg.is_user || msg.is_system) return;

    const label = msg.extra?.mood ?? currentMood;
    const moodDef = getMoodEmoji(label);

    const mesEl = document.querySelector(`#chat .mes[mesid="${messageId}"]`);
    if (!mesEl) return;

    // Insert into the name/timestamp line, just before the timestamp.
    const nameLine = mesEl.querySelector('.mes_block .ch_name .alignItemsBaseline')
        ?? mesEl.querySelector('.name_text')?.parentElement;
    if (!nameLine) return;

    let indicator = nameLine.querySelector('.mood-indicator');
    if (!indicator) {
        indicator = document.createElement('div');
        indicator.className = 'mood-indicator';
        const timestamp = nameLine.querySelector('.timestamp');
        if (timestamp) nameLine.insertBefore(indicator, timestamp);
        else nameLine.appendChild(indicator);
    }

    indicator.dataset.mood = label;
    indicator.title = moodDef.title;

    const emojiVal = moodDef.emoji ?? '';
    const isImage = /\.(png|jpe?g|gif|svg|webp)$/i.test(emojiVal) || emojiVal.startsWith('http') || emojiVal.startsWith('/');
    const emojiHtml = isImage
        ? `<img class="mood-img" src="${isImage && !emojiVal.startsWith('http') && !emojiVal.startsWith('/') ? `${EXT_BASE}${emojiVal}` : emojiVal}" alt="${moodDef.title}" />`
        : `<span class="mood-emoji">${emojiVal}</span>`;

    indicator.innerHTML = `${emojiHtml}<span class="mood-name">${moodDef.title}</span>`;
}

function refreshAllIcons() {
    const s = settings();
    const ctx = getCtx();
    if (!s.enabled || !Array.isArray(ctx.chat)) return;

    ctx.chat.forEach((msg, i) => {
        if (!msg || msg.is_user || msg.is_system) return;
        injectMoodIcon(i);
    });
}

// ── Generate interceptor ──────────────────────────────────────────────────────

globalThis.Mood_interceptGeneration = async function(chat, contextSize, abort, type) {
    const s = extension_settings[EXT_NAME];
    if (!s?.enabled || type === 'quiet') return;

    const instruction = s.instruction.replace('{mood_list}', s.moods.map(m => m.label).join(', '));

    chat.splice(chat.length - 1, 0, {
        is_user: false,
        name: 'System',
        mes: instruction,
        send_date: Date.now(),
    });
};

// ── Settings UI ───────────────────────────────────────────────────────────────

function escHtml(v) {
    return String(v ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function moodPreviewHtml(val) {
    const isImage = /\.(png|jpe?g|gif|svg|webp)$/i.test(val) || val?.startsWith('http') || val?.startsWith('/');
    if (isImage) {
        const src = (val.startsWith('http') || val.startsWith('/'))
            ? val
            : `${EXT_BASE}${val}`;
        return `<img class="mood-preview-img" src="${escHtml(src)}" alt="" />`;
    }
    return `<span class="mood-preview-text">${escHtml(val ?? '')}</span>`;
}

function renderMoodRows() {
    const list = document.getElementById('mood_list');
    if (!list) return;
    list.innerHTML = settings().moods.map((m, i) => `
        <div class="mood-row" data-index="${i}">
            <span class="mood-preview">${moodPreviewHtml(m.emoji)}</span>
            <input class="text_pole mood-emoji" type="text" value="${escHtml(m.emoji)}" placeholder="emoji, image URL, or images/file.png" title="Emoji, full image URL, or a path relative to the extension folder (e.g. images/happy.png)" />
            <input class="text_pole mood-label" type="text" value="${escHtml(m.label)}" placeholder="label" />
            <input class="text_pole mood-title" type="text" value="${escHtml(m.title)}" placeholder="display name" />
            <button class="menu_button mood-delete" title="Remove">✕</button>
        </div>
    `).join('');
}

function addSettingsUI() {
    const s = settings();
    const html = `
<div class="mood-settings">
    <div class="inline-drawer">
        <div class="inline-drawer-toggle inline-drawer-header">
            <b>Mood</b>
            <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
        </div>
        <div class="inline-drawer-content">
            <label class="checkbox_label">
                <input id="mood_enabled" type="checkbox" ${s.enabled ? 'checked' : ''} />
                <span>Enable mood display</span>
            </label>

            <hr class="sysHR" />
            <p class="mood-section-label">Instruction</p>
            <small style="color:rgba(255,255,255,0.45)">Use <code>{mood_list}</code> where the mood labels should appear.</small>
            <textarea id="mood_instruction" class="text_pole textarea_compact" rows="4">${escHtml(s.instruction)}</textarea>

            <hr class="sysHR" />
            <p class="mood-section-label">Moods</p>
            <small style="color:rgba(255,255,255,0.45)">emoji or image URL · label (used in tag) · display name</small>
            <div id="mood_list" class="mood-list"></div>
            <button id="mood_add" class="menu_button" style="margin-top:6px">+ Add mood</button>

            <hr class="sysHR" />
            <div class="mood-row">
                <label style="min-width:130px;color:rgba(255,255,255,0.55)">Default mood</label>
                <input id="mood_default" type="text" class="text_pole" value="${escHtml(s.defaultMood)}" placeholder="neutral" style="width:120px" />
            </div>
            <div class="mood-row" style="margin-top:8px">
                <label style="min-width:130px;color:rgba(255,255,255,0.55)">Icon size</label>
                <input id="mood_scale" type="range" min="0.5" max="2.5" step="0.05" value="${s.iconScale ?? 1.0}" style="flex:1" />
                <span id="mood_scale_val" style="min-width:32px;text-align:right;color:rgba(255,255,255,0.55)">${(s.iconScale ?? 1.0).toFixed(2)}×</span>
            </div>
            <div class="mood-row" style="margin-top:8px">
                <label style="min-width:130px;color:rgba(255,255,255,0.55)">Text size</label>
                <input id="mood_name_scale" type="range" min="0.5" max="2.5" step="0.05" value="${s.nameScale ?? 1.0}" style="flex:1" />
                <span id="mood_name_scale_val" style="min-width:32px;text-align:right;color:rgba(255,255,255,0.55)">${(s.nameScale ?? 1.0).toFixed(2)}×</span>
            </div>

            <hr class="sysHR" />
            <button id="mood_refresh" class="menu_button">Refresh all icons</button>
        </div>
    </div>
</div>`;

    $('#extensions_settings').append(html);
    renderMoodRows();

    $('#mood_enabled').on('change', function() {
        settings().enabled = !!$(this).prop('checked');
        saveSettingsDebounced();
        if (settings().enabled) refreshAllIcons();
    });

    $('#mood_instruction').on('input', function() {
        settings().instruction = $(this).val();
        saveSettingsDebounced();
    });

    $('#mood_default').on('change', function() {
        settings().defaultMood = $(this).val().trim().toLowerCase() || 'neutral';
        saveSettingsDebounced();
    });

    $('#mood_scale').on('input', function() {
        const val = parseFloat($(this).val());
        settings().iconScale = val;
        $('#mood_scale_val').text(val.toFixed(2) + '×');
        applyScale(val, settings().nameScale ?? 1.0);
        saveSettingsDebounced();
    });

    $('#mood_name_scale').on('input', function() {
        const val = parseFloat($(this).val());
        settings().nameScale = val;
        $('#mood_name_scale_val').text(val.toFixed(2) + '×');
        applyScale(settings().iconScale ?? 1.0, val);
        saveSettingsDebounced();
    });

    $('#mood_add').on('click', () => {
        settings().moods.push({ label: 'new', emoji: '🙂', title: 'New mood' });
        renderMoodRows();
        saveSettingsDebounced();
    });

    $('#mood_refresh').on('click', refreshAllIcons);

    $('#mood_list').on('input change', '.mood-emoji, .mood-label, .mood-title', function() {
        const row = this.closest('.mood-row');
        const i = parseInt(row.dataset.index);
        const moods = settings().moods;
        if (!moods[i]) return;
        moods[i].emoji = row.querySelector('.mood-emoji').value;
        moods[i].label = row.querySelector('.mood-label').value.toLowerCase().trim();
        moods[i].title = row.querySelector('.mood-title').value;
        row.querySelector('.mood-preview').innerHTML = moodPreviewHtml(moods[i].emoji);
        saveSettingsDebounced();
    });

    $('#mood_list').on('click', '.mood-delete', function() {
        const i = parseInt(this.closest('.mood-row').dataset.index);
        settings().moods.splice(i, 1);
        renderMoodRows();
        saveSettingsDebounced();
    });
}

// ── Events ────────────────────────────────────────────────────────────────────

function registerEvents() {
    eventSource.on(event_types.MESSAGE_RECEIVED, (messageId) => {
        if (!settings().enabled) return;
        processMessage(messageId);
    });

    eventSource.on(event_types.CHARACTER_MESSAGE_RENDERED, (messageId) => {
        if (!settings().enabled) return;
        injectMoodIcon(messageId);
    });

    eventSource.on(event_types.CHAT_CHANGED, () => {
        loadCurrentMood();
    });

    eventSource.on(event_types.CHAT_LOADED, () => {
        loadCurrentMood();
        setTimeout(refreshAllIcons, 300);
    });
}

// ── Entry point ───────────────────────────────────────────────────────────────

jQuery(() => {
    loadSettings();
    addSettingsUI();
    registerEvents();
    loadCurrentMood();
    applyScale(settings().iconScale ?? 1.0, settings().nameScale ?? 1.0);
    console.log(`[${EXT_NAME}] Mood loaded`);
});
