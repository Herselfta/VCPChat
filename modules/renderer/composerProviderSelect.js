/**
 * 输入框内的上游服务商选择器（fork 特性）。
 * 紧邻上游 ComposerModelSelect 左侧，复用其无框触发器与浮层视觉变量。
 * 服务商清单由后端 /v1/providers 同步进 settings.upstreamProviders，前端不持有密钥。
 */
(function () {
    const STYLE_ID = 'vcp-composer-provider-select-style';
    const CSS = `
.vcp-provider-select {
    position: relative;
    display: inline-flex;
    margin-left: auto !important;
    margin-right: 2px;
    flex: 0 0 auto;
    min-width: 0;
}
.vcp-provider-select:not([hidden]) ~ .vcp-model-select { margin-left: 0 !important; }
.vcp-provider-select:not([hidden]) ~ :is(#mainVoiceInputBtn, #optimizeInputBtn, #sendMessageBtn, .chat-send-button) { margin-left: 0 !important; }
.vcp-provider-select[hidden] { display: none !important; }
.vcp-provider-select .vcp-model-select-trigger {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-height: 28px;
    height: auto;
    padding: 4px 4px 4px 8px;
    max-width: 150px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    cursor: pointer;
    color: var(--vcp-ui-text-2, #a7afb1);
    font: inherit;
    font-size: 13px;
    line-height: 20px;
    transition: background-color .15s, color .15s;
}
.vcp-provider-select .vcp-model-select-trigger:hover,
.vcp-provider-select .vcp-model-select-trigger[aria-expanded="true"] {
    background: var(--vcp-ui-interactive-hover, rgba(127,127,127,.16));
    color: var(--vcp-ui-text-0, currentColor);
}
.vcp-provider-select-label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 118px;
    text-align: left;
}
.vcp-provider-picker-popup {
    position: absolute;
    right: 0;
    bottom: calc(100% + 6px);
    z-index: 1000;
    min-width: 200px;
    max-width: min(280px, calc(100vw - 32px));
    padding: 6px;
    border-radius: 10px;
    background: var(--vcp-ui-surface-raised, var(--secondary-bg, #2b2f31));
    color: var(--vcp-ui-text-0, var(--primary-text, #e6e9ea));
    border: 1px solid var(--vcp-ui-border, rgba(127,127,127,.25));
    box-shadow: 0 8px 24px rgba(0,0,0,.28);
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: 2px;
}
.vcp-provider-picker-header {
    padding: 4px 8px 6px;
    font-size: 12px;
    font-weight: 600;
    border-bottom: 1px solid var(--vcp-ui-border, rgba(127,127,127,.18));
    margin-bottom: 2px;
}
.vcp-provider-picker-option {
    width: 100%;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: inherit;
    cursor: pointer;
    padding: 6px 8px;
    font: inherit;
    font-size: 13px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    text-align: left;
    transition: background-color .12s;
}
.vcp-provider-picker-option:hover,
.vcp-provider-picker-option:focus-visible {
    background: var(--vcp-ui-interactive-hover, rgba(127,127,127,.16));
    outline: none;
}
.vcp-provider-picker-option[aria-selected="true"] {
    color: var(--vcp-ui-accent, #4daafc);
    font-weight: 600;
}
.vcp-provider-picker-option-meta {
    display: flex;
    flex-direction: column;
    min-width: 0;
    flex: 1;
}
.vcp-provider-picker-option-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.vcp-provider-picker-option-id {
    font-size: 11px;
    font-weight: 400;
    opacity: .6;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.vcp-provider-picker-check {
    flex: none;
    font-size: 12px;
}
`;

    function normalizeProviders(settings) {
        const list = Array.isArray(settings?.upstreamProviders) ? settings.upstreamProviders : [];
        const cleaned = list
            .filter(p => p && typeof p.name === 'string' && p.name.trim())
            .map(p => ({ name: p.name.trim(), displayName: (p.displayName || p.name).trim() }));
        return cleaned.length > 0
            ? cleaned
            : [{ name: 'default', displayName: '默认后端 (config.env)' }];
    }

    function init({ getSettings, onSelect }) {
        const actions = document.querySelector('.chat-input-actions');
        if (!actions || typeof getSettings !== 'function' || typeof onSelect !== 'function') {
            return { refresh() {}, dispose() {} };
        }

        if (!document.getElementById(STYLE_ID)) {
            const style = document.createElement('style');
            style.id = STYLE_ID;
            style.textContent = CSS;
            document.head.appendChild(style);
        }

        const wrap = document.createElement('div');
        wrap.className = 'vcp-provider-select';
        wrap.hidden = false;

        const trigger = document.createElement('button');
        trigger.type = 'button';
        trigger.className = 'vcp-model-select-trigger';
        trigger.title = '切换上游服务商';
        trigger.setAttribute('aria-haspopup', 'listbox');
        trigger.setAttribute('aria-expanded', 'false');

        const labelEl = document.createElement('span');
        labelEl.className = 'vcp-provider-select-label';

        const chevron = document.createElement('span');
        chevron.className = 'vcp-ui-icon';
        chevron.setAttribute('aria-hidden', 'true');
        chevron.textContent = 'chevron-down';

        trigger.append(labelEl, chevron);
        wrap.appendChild(trigger);

        const modelSelect = actions.querySelector(':scope > .vcp-model-select');
        const anchor = modelSelect
            || document.getElementById('mainVoiceInputBtn')
            || actions.querySelector(':scope > #optimizeInputBtn')
            || document.getElementById('sendMessageBtn');
        if (anchor && anchor.parentNode === actions) actions.insertBefore(wrap, anchor);
        else actions.appendChild(wrap);

        let popup = null;
        let disposed = false;

        const getState = () => {
            const settings = getSettings() || {};
            const providers = normalizeProviders(settings);
            const activeName = settings.activeUpstreamProvider || 'default';
            const active = providers.find(p => p.name === activeName) || providers[0];
            return { providers, active };
        };

        const closePopup = () => {
            if (!popup) return;
            popup.remove();
            popup = null;
            trigger.setAttribute('aria-expanded', 'false');
        };

        const refresh = () => {
            if (disposed) return;
            const { providers, active } = getState();
            wrap.hidden = providers.length === 0;
            labelEl.textContent = active ? active.displayName : '默认后端';
            trigger.title = active ? `上游服务商：${active.displayName} (${active.name})` : '切换上游服务商';
            if (popup) renderPopupOptions();
        };

        const renderPopupOptions = () => {
            if (!popup) return;
            const { providers, active } = getState();
            popup.innerHTML = '';

            const header = document.createElement('div');
            header.className = 'vcp-provider-picker-header';
            header.textContent = '上游服务商';
            popup.appendChild(header);

            providers.forEach(p => {
                const isSelected = active && p.name === active.name;
                const opt = document.createElement('button');
                opt.type = 'button';
                opt.className = 'vcp-provider-picker-option';
                opt.setAttribute('role', 'option');
                opt.setAttribute('aria-selected', isSelected ? 'true' : 'false');

                const meta = document.createElement('span');
                meta.className = 'vcp-provider-picker-option-meta';
                const nameEl = document.createElement('span');
                nameEl.className = 'vcp-provider-picker-option-name';
                nameEl.textContent = p.displayName;
                meta.appendChild(nameEl);
                if (p.name !== p.displayName) {
                    const idEl = document.createElement('span');
                    idEl.className = 'vcp-provider-picker-option-id';
                    idEl.textContent = p.name;
                    meta.appendChild(idEl);
                }

                const check = document.createElement('span');
                check.className = 'vcp-provider-picker-check';
                check.setAttribute('aria-hidden', 'true');
                check.textContent = isSelected ? '✓' : '';

                opt.append(meta, check);
                opt.addEventListener('click', async () => {
                    closePopup();
                    if (isSelected) return;
                    const prevText = labelEl.textContent;
                    labelEl.textContent = p.displayName;
                    try {
                        await onSelect(p);
                        refresh();
                    } catch (err) {
                        labelEl.textContent = prevText;
                        console.error('[ComposerProviderSelect] Switch failed:', err);
                    }
                });
                popup.appendChild(opt);
            });
        };

        const openPopup = () => {
            if (popup || disposed) return;
            popup = document.createElement('div');
            popup.className = 'vcp-provider-picker-popup';
            popup.setAttribute('role', 'listbox');
            popup.setAttribute('aria-label', '选择上游服务商');
            renderPopupOptions();
            wrap.appendChild(popup);
            trigger.setAttribute('aria-expanded', 'true');
        };

        const onTriggerClick = (e) => {
            e.stopPropagation();
            if (popup) closePopup();
            else openPopup();
        };

        const onDocClick = (e) => {
            if (popup && !wrap.contains(e.target)) closePopup();
        };

        const onKeyDown = (e) => {
            if (e.key === 'Escape' && popup) {
                e.stopPropagation();
                closePopup();
                trigger.focus();
            }
        };

        trigger.addEventListener('click', onTriggerClick);
        document.addEventListener('click', onDocClick);
        document.addEventListener('keydown', onKeyDown, true);
        window.addEventListener('global-settings-updated', refresh);
        refresh();

        return {
            refresh,
            dispose() {
                if (disposed) return;
                disposed = true;
                closePopup();
                trigger.removeEventListener('click', onTriggerClick);
                document.removeEventListener('click', onDocClick);
                document.removeEventListener('keydown', onKeyDown, true);
                window.removeEventListener('global-settings-updated', refresh);
                wrap.remove();
                document.getElementById(STYLE_ID)?.remove();
            },
        };
    }

    window.ComposerProviderSelect = { init };
})();
