/**
 * 输入框内的上游服务商选择器（fork 特性）。
 * 紧邻上游 ComposerModelSelect 左侧，直接复用上游 trigger/label/popup 类名与定位公式。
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
    flex: 0 1 auto;
    min-width: 0;
}
.vcp-provider-select:not([hidden]) ~ .vcp-model-select { margin-left: 0 !important; }
.vcp-provider-select:not([hidden]) ~ :is(#mainVoiceInputBtn, #optimizeInputBtn, #sendMessageBtn, .chat-send-button) { margin-left: 0 !important; }
.vcp-provider-select[hidden] { display: none !important; }
.vcp-provider-picker-id {
    font-size: 11px;
    font-weight: 400;
    opacity: .5;
    flex: none;
    max-width: 96px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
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
        trigger.setAttribute('aria-haspopup', 'listbox');
        trigger.setAttribute('aria-expanded', 'false');

        const labelEl = document.createElement('span');
        labelEl.className = 'vcp-model-select-label';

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
        let menuResizeObserver = null;
        let savedTitle = '';
        let disposed = false;

        const getState = () => {
            const settings = getSettings() || {};
            const providers = normalizeProviders(settings);
            const activeName = settings.activeUpstreamProvider || 'default';
            const active = providers.find(p => p.name === activeName) || providers[0];
            return { providers, active };
        };

        const computeTitle = (active) => (
            active ? `上游服务商：${active.displayName} (${active.name})` : '切换上游服务商'
        );

        // 与上游 model-picker-popup.js 保持同一套基于 .chat-input-card 顶边与右边的锚定逻辑
        const positionMenu = () => {
            if (!popup) return;
            const card = wrap.closest('.chat-input-card, .side-chat-input-card');
            if (card) {
                const cardRect = card.getBoundingClientRect();
                const wrapRect = wrap.getBoundingClientRect();
                popup.style.bottom = `${wrapRect.bottom - cardRect.top + 4}px`;
                popup.style.right = `${wrapRect.right - cardRect.right}px`;
            }
        };

        const closePopup = () => {
            menuResizeObserver?.disconnect();
            menuResizeObserver = null;
            window.removeEventListener('resize', positionMenu);
            if (!popup) return;
            popup.remove();
            popup = null;
            trigger.setAttribute('aria-expanded', 'false');
            // 菜单关闭后恢复悬停提示
            if (savedTitle) trigger.title = savedTitle;
        };

        const renderPopupOptions = () => {
            if (!popup) return;
            const { providers, active } = getState();
            popup.replaceChildren();

            const header = document.createElement('div');
            header.className = 'vcp-model-picker-header';
            const headerTitle = document.createElement('span');
            headerTitle.className = 'vcp-model-picker-header-title';
            headerTitle.textContent = '上游服务商';
            header.appendChild(headerTitle);

            const list = document.createElement('div');
            list.className = 'vcp-model-picker-list';
            list.setAttribute('role', 'listbox');
            list.setAttribute('aria-label', '选择上游服务商');

            providers.forEach(p => {
                const isSelected = active && p.name === active.name;
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'vcp-model-picker-item vcp-model-select-item' + (isSelected ? ' active' : '');
                btn.setAttribute('role', 'option');
                btn.setAttribute('aria-selected', String(isSelected));
                btn.dataset.provider = p.name;

                const checkSpan = document.createElement('span');
                checkSpan.className = 'picker-check';
                checkSpan.textContent = isSelected ? '✓' : '';

                const nameSpan = document.createElement('span');
                nameSpan.className = 'picker-name';
                nameSpan.textContent = p.displayName;
                nameSpan.title = p.name;

                btn.append(checkSpan, nameSpan);

                if (p.name !== p.displayName) {
                    const idSpan = document.createElement('span');
                    idSpan.className = 'vcp-provider-picker-id';
                    idSpan.textContent = p.name;
                    btn.appendChild(idSpan);
                }

                btn.addEventListener('click', async (e) => {
                    e.stopPropagation();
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
                list.appendChild(btn);
            });

            popup.append(header, list);
        };

        const openPopup = () => {
            if (popup || disposed) return;
            // 打开时立即移除原生 title，防止悬停提示在点击后仍悬停遮挡弹层
            if (trigger.hasAttribute('title')) {
                savedTitle = trigger.title || savedTitle;
                trigger.removeAttribute('title');
            }
            popup = document.createElement('div');
            popup.className = 'vcp-model-picker-popup vcp-model-select-menu vcp-provider-picker-popup';
            popup.dataset.mode = 'select';
            renderPopupOptions();
            wrap.appendChild(popup);
            trigger.setAttribute('aria-expanded', 'true');

            positionMenu();
            window.addEventListener('resize', positionMenu);
            if (typeof ResizeObserver !== 'undefined') {
                menuResizeObserver = new ResizeObserver(positionMenu);
                menuResizeObserver.observe(wrap);
                const card = wrap.closest('.chat-input-card, .side-chat-input-card');
                if (card) menuResizeObserver.observe(card);
            }

            const focusTarget = popup.querySelector('.vcp-model-picker-item.active')
                || popup.querySelector('.vcp-model-picker-item');
            focusTarget?.focus?.();
        };

        const refresh = () => {
            if (disposed) return;
            const { providers, active } = getState();
            wrap.hidden = providers.length === 0;
            if (wrap.hidden) {
                closePopup();
                return;
            }
            labelEl.textContent = active ? active.displayName : '默认后端';
            savedTitle = computeTitle(active);
            if (!popup) trigger.title = savedTitle;
            if (popup) renderPopupOptions();
        };

        const onTriggerClick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (popup) closePopup();
            else openPopup();
        };

        // 与上游一致：在 capture 阶段监听 mousedown，避免两张浮层同时挂着
        const onDocDown = (e) => {
            if (popup && !wrap.contains(e.target)) closePopup();
        };

        const onKeyDown = (e) => {
            if (!popup) return;
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                closePopup();
                trigger.focus?.();
            } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                const items = Array.from(popup.querySelectorAll('.vcp-model-picker-item'));
                if (!items.length) return;
                const currentIdx = items.indexOf(document.activeElement);
                e.preventDefault();
                const next = e.key === 'ArrowDown'
                    ? (currentIdx + 1) % items.length
                    : (currentIdx - 1 + items.length) % items.length;
                items[next]?.focus?.();
            } else if (e.key === 'Enter' && document.activeElement?.classList?.contains('vcp-model-picker-item')) {
                e.preventDefault();
                document.activeElement.click();
            }
        };

        const onWindowBlur = () => {
            if (popup) closePopup();
        };

        trigger.addEventListener('click', onTriggerClick);
        document.addEventListener('mousedown', onDocDown, true);
        document.addEventListener('keydown', onKeyDown, true);
        window.addEventListener('blur', onWindowBlur);
        window.addEventListener('global-settings-updated', refresh);
        refresh();

        return {
            refresh,
            close: closePopup,
            dispose() {
                if (disposed) return;
                disposed = true;
                closePopup();
                trigger.removeEventListener('click', onTriggerClick);
                document.removeEventListener('mousedown', onDocDown, true);
                document.removeEventListener('keydown', onKeyDown, true);
                window.removeEventListener('blur', onWindowBlur);
                window.removeEventListener('global-settings-updated', refresh);
                wrap.remove();
                document.getElementById(STYLE_ID)?.remove();
            },
        };
    }

    window.ComposerProviderSelect = { init };
})();
