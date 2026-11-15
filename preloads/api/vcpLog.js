'use strict';

// VCPLog：与 VCP 服务器日志 WebSocket 的连接、消息收发，以及日志窗口。
// 主进程：main.js（connect-vcplog / disconnect-vcplog / send-vcplog-message / proactive-notification）、modules/ipc/windowHandlers.js（open-log-window）
const { send, on } = require('../core/define');

module.exports = {
    handlers: ['main.js', 'modules/ipc/windowHandlers.js'],
    roles: ['chat'],
    api: {
        connectVCPLog: send('connect-vcplog', (url, key) => [{ url, key }]),
        disconnectVCPLog: send('disconnect-vcplog'),
        onVCPLogMessage: on('vcp-log-message'),
        onVCPLogStatus: on('vcp-log-status'),
        // fork 特性（批7-E）：Agent 主动联络 OS 通知点击/浮现事件；旧架构时 chat/desktop 两
        // 角色 preload 均暴露此订阅，此处保留同面（桌面窗口 electronAPI 兼容层可见）。
        onProactiveNotification: on('proactive-notification').roles('chat', 'desktop'),
        sendVCPLogMessage: send('send-vcplog-message', 'data').roles('chat', 'utility'),
        openLogWindow: send('open-log-window').roles('utility'),
    },
};