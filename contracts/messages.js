const crypto = require('crypto');
const messageType = require('./messages-type.js');
const {
    REQUEST_LATEST_BLOCK,
    RECEIVE_LATEST_BLOCK,
    REQUEST_LATEST_BLOCKCHAIN,
    RECEIVE_LATEST_BLOCKCHAIN,
    HANDSHAKE
} = messageType;

// P2P 协议版本与消息校验口径
const PROTOCOL_VERSION = 1;

/**
 * 统一封装协议消息：附加版本号、消息唯一标识与校验和
 * 校验和覆盖除自身以外的全部字段，接收端可据此识别损坏或伪造消息
 */
function fengzhuangXiaoxi(type, data) {
    const jichu = {
        version: PROTOCOL_VERSION,
        type,
        msgId: crypto.randomUUID(),
        data
    };
    const xiaoyanhe = crypto
        .createHash('sha256')
        .update(JSON.stringify(jichu))
        .digest('hex')
        .slice(0, 16);
    return { ...jichu, checksum: xiaoyanhe };
}

class Messages {
    // 协议版本
    static get PROTOCOL_VERSION() {
        return PROTOCOL_VERSION;
    }

    // 校验收到消息的版本与校验和，合法返回 null
    static jiaoyanXiaoxi(message) {
        if (!message || typeof message !== 'object') {
            return '消息格式非法';
        }
        if (message.version !== PROTOCOL_VERSION) {
            return `协议版本不匹配: ${message.version}`;
        }
        if (!message.msgId || typeof message.msgId !== 'string') {
            return '消息缺少唯一标识 msgId';
        }
        const jichu = {
            version: message.version,
            type: message.type,
            msgId: message.msgId,
            data: message.data
        };
        const qidai = crypto
            .createHash('sha256')
            .update(JSON.stringify(jichu))
            .digest('hex')
            .slice(0, 16);
        if (qidai !== message.checksum) {
            return '消息校验和不匹配（消息可能损坏或被篡改）';
        }
        return null;
    }

    // 请求最新区块的消息函数
    static getLatestBlock() {
        return fengzhuangXiaoxi(REQUEST_LATEST_BLOCK);
    }

    // 响应最新区块的消息函数（将最新的区块发送给请求方）
    static sendLatestBlock(block) {
        return fengzhuangXiaoxi(RECEIVE_LATEST_BLOCK, block);
    }

    // 请求整个区块链的消息函数
    static getBlockchain() {
        return fengzhuangXiaoxi(REQUEST_LATEST_BLOCKCHAIN);
    }

    // 响应整个区块链的消息函数（将整个区块链发送给请求方）
    static sendBlockchain(blockchain) {
        return fengzhuangXiaoxi(RECEIVE_LATEST_BLOCKCHAIN, blockchain);
    }

    // 发送握手消息，包含本节点的监听端口
    static sendHandshake(port) {
        return fengzhuangXiaoxi(HANDSHAKE, { port });
    }
}

module.exports = Messages;
