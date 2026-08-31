// modules/renderer/domBuilder.js

/**
 * @typedef {import('./messageRenderer.js').Message} Message
 * @typedef {import('./messageRenderer.js').CurrentSelectedItem} CurrentSelectedItem
 */

/**
 * Creates the basic HTML structure (skeleton) for a message item.
 * @param {Message} message - The message object.
 * @param {object} globalSettings - The global settings object.
 * @param {CurrentSelectedItem} currentSelectedItem - The currently selected agent or group.
 * @returns {{
 *   messageItem: HTMLElement,
 *   contentDiv: HTMLElement,
 *   avatarImg: HTMLImageElement | null,
 *   senderNameDiv: HTMLElement | null,
 *   nameTimeDiv: HTMLElement | null,
 *   detailsAndBubbleWrapper: HTMLElement | null
 * }} An object containing the created DOM elements.
 */

function fixVoiceChatAssetPath(url, ownerWindow = null) {
    if (!url) return url;
    const pathname = ownerWindow?.location?.pathname || '';
    const isVoiceChatPage = pathname.replace(/\\/g, '/').includes('/Voicechatmodules/');
    if (!isVoiceChatPage) return url;
    if (url.startsWith('assets/')) return `../${url}`;
    return url;
}

// 批6-A：主动消息场景 → 徽标文案（AgentHeartbeat 的 scenario 值）
export const PROACTIVE_SCENARIO_LABELS = {
    idle_nudge: '想起你',
    time_node: '此刻',
    mood_shift: '牵挂',
    mood_bright: '分享',
    spontaneous: '悄悄话',
    reply_followup: '回来看看',
    _default: '悄悄话',
};

function padTimestampPart(value) {
    return String(value).padStart(2, '0');
}

export function formatMessageTimestamp(timestamp) {
    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) {
        return '';
    }

    const year = date.getFullYear();
    const month = padTimestampPart(date.getMonth() + 1);
    const day = padTimestampPart(date.getDate());
    const hours = padTimestampPart(date.getHours());
    const minutes = padTimestampPart(date.getMinutes());

    return `${year}-${month}-${day} ${hours}:${minutes}`;
}

const USER_MESSAGE_LAYOUT_CLASSES = [
    'user-bubble-ui-enabled',
    'user-bubble-ui-disabled',
    'user-bubble-meta-hidden'
];

export function applyUserMessageLayoutState(messageItem, globalSettings) {
    if (!messageItem?.classList || !messageItem.classList.contains('user')) {
        return;
    }

    messageItem.classList.remove(...USER_MESSAGE_LAYOUT_CLASSES);

    const bubbleUiEnabled = globalSettings?.enableUserChatBubbleUi !== false;
    const showUserMeta = globalSettings?.showUserMetaInChatBubbleUi !== false;

    if (bubbleUiEnabled) {
        messageItem.classList.add('user-bubble-ui-enabled');
        if (!showUserMeta) {
            messageItem.classList.add('user-bubble-meta-hidden');
        }
        return;
    }

    messageItem.classList.add('user-bubble-ui-disabled');
}

export function createMessageSkeleton(message, globalSettings, currentSelectedItem, domRealm = {}) {
    const ownerDocument = domRealm.document || domRealm.root?.ownerDocument;
    if (!ownerDocument?.createElement) throw new TypeError('createMessageSkeleton requires a DOM document');
    const ownerWindow = domRealm.window || ownerDocument.defaultView;
    const messageItem = ownerDocument.createElement('div');
    messageItem.classList.add('message-item', message.role);
    if (message.isGroupMessage) messageItem.classList.add('group-message-item');
    // 批6-A：Agent 主动消息差异化渲染（心跳推送的条目带 proactive:true/scenario）
    if (message.proactive === true) {
        messageItem.classList.add('proactive');
        if (message.scenario) messageItem.dataset.scenario = String(message.scenario);
    }
    messageItem.dataset.timestamp = String(message.timestamp);
    messageItem.dataset.messageId = message.id;
    if (message.agentId) messageItem.dataset.agentId = message.agentId;
    applyUserMessageLayoutState(messageItem, globalSettings);

    const contentDiv = ownerDocument.createElement('div');
    contentDiv.classList.add('md-content');

    let avatarImg = null,
        nameTimeDiv = null,
        senderNameDiv = null,
        detailsAndBubbleWrapper = null;
    let avatarUrlToUse, senderNameToUse;

    if (message.role === 'user') {
        avatarUrlToUse = globalSettings.userAvatarUrl || 'assets/default_user_avatar.png';
        senderNameToUse = message.name || globalSettings.userName || '你';
    } else if (message.role === 'assistant') {
        if (message.isGroupMessage) {
            avatarUrlToUse = message.avatarUrl || 'assets/default_avatar.png';
            senderNameToUse = message.name || '群成员';
        } else if (message.avatarUrl || currentSelectedItem?.avatarUrl) {
            avatarUrlToUse = message.avatarUrl || currentSelectedItem.avatarUrl;
            senderNameToUse = message.name || currentSelectedItem?.name || 'AI';
        } else {
            avatarUrlToUse = 'assets/default_avatar.png';
            senderNameToUse = message.name || 'AI';
        }
    }

    if (message.role === 'user' || message.role === 'assistant') {
        avatarImg = ownerDocument.createElement('img');
        avatarImg.classList.add('chat-avatar');
        avatarImg.src = fixVoiceChatAssetPath(avatarUrlToUse, ownerWindow);
        avatarImg.alt = `${senderNameToUse} 头像`;
        avatarImg.onerror = () => {
            avatarImg.onerror = null;
            avatarImg.src = fixVoiceChatAssetPath(message.role === 'user' ? 'assets/default_user_avatar.png' : 'assets/default_avatar.png', ownerWindow);
        };

        nameTimeDiv = ownerDocument.createElement('div');
        nameTimeDiv.classList.add('name-time-block');

        senderNameDiv = ownerDocument.createElement('div');
        senderNameDiv.classList.add('sender-name');
        senderNameDiv.textContent = senderNameToUse;

        nameTimeDiv.appendChild(senderNameDiv);

        if (message.timestamp && !message.isThinking) {
            const timestampDiv = ownerDocument.createElement('div');
            timestampDiv.classList.add('message-timestamp');
            timestampDiv.textContent = formatMessageTimestamp(message.timestamp);
            nameTimeDiv.appendChild(timestampDiv);
        }

        // 批6-A：主动消息场景徽标（「悄悄话/牵挂/想起你…」），挂在名称时间行
        if (message.proactive === true && message.role === 'assistant') {
            const badge = ownerDocument.createElement('div');
            badge.classList.add('proactive-badge');
            badge.textContent = PROACTIVE_SCENARIO_LABELS[message.scenario] || PROACTIVE_SCENARIO_LABELS._default;
            if (message.scenario) badge.title = `主动场景: ${message.scenario}`;
            nameTimeDiv.appendChild(badge);
        }

        detailsAndBubbleWrapper = ownerDocument.createElement('div');
        detailsAndBubbleWrapper.classList.add('details-and-bubble-wrapper');
        detailsAndBubbleWrapper.appendChild(nameTimeDiv);
        detailsAndBubbleWrapper.appendChild(contentDiv);

        messageItem.appendChild(avatarImg);
        messageItem.appendChild(detailsAndBubbleWrapper);
    } else { // system messages
        messageItem.appendChild(contentDiv);
        messageItem.classList.add('system-message-layout');
    }

    return { messageItem, contentDiv, avatarImg, senderNameDiv, nameTimeDiv, detailsAndBubbleWrapper };
}
