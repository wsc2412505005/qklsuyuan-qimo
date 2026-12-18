// 引入 crypto，用于 SHA-256 哈希与默克尔根计算
const crypto = require('crypto');

// 当前区块哈希口径版本，便于后续升级与兼容判断
const HASH_VERSION = 1;

/**
 * 对任意值做规范化序列化：对象键按字典序递归排序，保证同一内容哈希一致
 */
function guifanHuaXulieHua(value) {
    if (value === null || typeof value !== 'object') {
        return JSON.stringify(value);
    }
    if (Array.isArray(value)) {
        return `[${value.map((item) => guifanHuaXulieHua(item)).join(',')}]`;
    }
    const jian = Object.keys(value).sort();
    const neirong = jian
        .map((k) => `${JSON.stringify(k)}:${guifanHuaXulieHua(value[k])}`)
        .join(',');
    return `{${neirong}}`;
}

function sha256(text) {
    return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

/**
 * 计算数据的默克尔根：数组按两两配对逐层哈希，单值则退化为内容哈希
 */
function jisuanMerkelGen(data) {
    let jiedian = Array.isArray(data) && data.length > 0
        ? data.map((item) => sha256(guifanHuaXulieHua(item)))
        : [sha256(guifanHuaXulieHua(data))];

    while (jiedian.length > 1) {
        const xiayiceng = [];
        for (let i = 0; i < jiedian.length; i += 2) {
            const zuo = jiedian[i];
            const you = jiedian[i + 1] || jiedian[i];
            xiayiceng.push(sha256(zuo + you));
        }
        jiedian = xiayiceng;
    }
    return jiedian[0];
}

/**
 * 区块哈希统一口径：版本、高度、前哈希、时间戳、默克尔根、随机数、难度
 * 使用规范化 JSON 序列化，避免分隔符拼接带来的歧义
 */
function jisuanQukuaiHash(fields) {
    const guifan = {
        version: fields.version || HASH_VERSION,
        index: fields.index,
        previousHash: fields.previousHash,
        timestamp: fields.timestamp,
        merkleRoot: fields.merkleRoot,
        nonce: fields.nonce,
        difficulty: fields.difficulty
    };
    return sha256(guifanHuaXulieHua(guifan));
}

// 定义一个区块的类，定义我们此区块链中每个区块的数据结构
class Block {
    // 构造函数，创建一个新的区块对象
    constructor(index, previousHash, timestamp, data, hash, nonce, difficulty = 3, merkleRoot = null, version = HASH_VERSION) {
        this.index = index;               // 区块索引
        this.previousHash = previousHash; // 前一个区块的哈希
        this.timestamp = timestamp;       // 时间戳 - 创建区块的时间
        this.data = data;                 // 区块数据（支持字符串或结构化溯源对象）
        this.hash = hash;                 // 当前区块的 hash 值，区块的唯一标识
        this.nonce = nonce;               // 随机数，用于工作量证明的计数器
        this.difficulty = difficulty;     // 出块时的难度目标
        this.merkleRoot = merkleRoot || jisuanMerkelGen(data); // 数据默克尔根
        this.version = version;           // 哈希口径版本
    }

    // 第一个创世区块：按统一哈希口径确定性生成并缓存
    static get genesis() {
        if (Block._genesis) {
            return Block._genesis;
        }
        const timestamp = 1508270000000;
        const data = 'first block';
        const difficulty = 3;
        const merkleRoot = jisuanMerkelGen(data);
        let nonce = 0;
        let hash = jisuanQukuaiHash({ index: 0, previousHash: '0', timestamp, merkleRoot, nonce, difficulty });
        while (!hash.startsWith('0'.repeat(difficulty))) {
            nonce += 1;
            hash = jisuanQukuaiHash({ index: 0, previousHash: '0', timestamp, merkleRoot, nonce, difficulty });
        }
        Block._genesis = new Block(0, '0', timestamp, data, hash, nonce, difficulty, merkleRoot);
        return Block._genesis;
    }

    static get HASH_VERSION() {
        return HASH_VERSION;
    }

    static guifanHuaXulieHua(value) {
        return guifanHuaXulieHua(value);
    }

    static jisuanMerkelGen(data) {
        return jisuanMerkelGen(data);
    }

    static jisuanQukuaiHash(fields) {
        return jisuanQukuaiHash(fields);
    }
}

// 导出这个 Block 类，让其他文件可以使用
module.exports = Block;
