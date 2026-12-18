#!/usr/bin/env node
const path = require('path');
const { spawn } = require('child_process');
const Blockchain = require('./Blockchain.js');
const PeerToPeer = require('./P2p.js');
const { qidongJiedianFuwu } = require('./jiedianFuwu.js');

// 一键启动课程要求的三个业务方节点
if (process.argv.includes('--all')) {
    const jiedianCanshu = [
        '--juese gongyingshang --p2p 2727 --api 3001',
        '--juese wuliu --p2p 2728 --api 3002 --peers 127.0.0.1:2727',
        '--juese haiguan --p2p 2729 --api 3003 --peers 127.0.0.1:2727,127.0.0.1:2728'
    ];
    const ziji = jiedianCanshu.map((canshu) => {
        const ziJincheng = spawn(process.execPath, [__filename, ...canshu.split(' ')], { stdio: 'inherit' });
        ziJincheng.on('exit', (code) => console.log(`[${canshu.split(' ')[1]}] 已退出，code=${code}`));
        return ziJincheng;
    });
    const guanbi = () => {
        ziji.forEach((ziJincheng) => ziJincheng.kill());
        process.exit(0);
    };
    process.on('SIGINT', guanbi);
    process.on('SIGTERM', guanbi);
    return;
}

/**
 * 解析命令行启动参数，例如：
 * --juese gongyingshang --p2p 2727 --api 3001 --peers 127.0.0.1:2728
 */
function jiexiQidongCanshu(canshuShuzu) {
    const jieguo = {
        juese: 'gongyingshang',
        p2pDuankou: null,
        apiDuankou: null,
        linjuLiebiao: []
    };

    for (let i = 0; i < canshuShuzu.length; i++) {
        const dangqian = canshuShuzu[i];
        const xiayige = canshuShuzu[i + 1];

        if (dangqian === '--juese' && xiayige) {
            jieguo.juese = xiayige;
            i++;
        } else if (dangqian === '--p2p' && xiayige) {
            jieguo.p2pDuankou = Number(xiayige);
            i++;
        } else if (dangqian === '--api' && xiayige) {
            jieguo.apiDuankou = Number(xiayige);
            i++;
        } else if (dangqian === '--peers' && xiayige) {
            jieguo.linjuLiebiao = xiayige
                .split(',')
                .map((xiang) => xiang.trim())
                .filter(Boolean);
            i++;
        }
    }

    return jieguo;
}

const qidongCanshu = jiexiQidongCanshu(process.argv.slice(2));

// 未传端口参数时，保留原有的 Vorpal 交互式命令行
if (!qidongCanshu.p2pDuankou && !qidongCanshu.apiDuankou) {
    const vorpal = require('vorpal')();
    vorpal.use(require('./cli.js'));
} else {
    const p2pDuankou = qidongCanshu.p2pDuankou || 2727;
    const apiDuankou = qidongCanshu.apiDuankou || 3001;
    const cunchuLujing = path.join(__dirname, 'data', `chain-${p2pDuankou}.json`);

    // 1. 初始化区块链与 P2P 实例
    const blockchain = new Blockchain(cunchuLujing);
    const p2p = new PeerToPeer(blockchain);

    // 2. 启动 P2P TCP 监听
    p2p.startServer(p2pDuankou);

    // 3. 启动节点 HTTP API 服务
    qidongJiedianFuwu({
        apiDuankou,
        jiedianJuese: qidongCanshu.juese,
        blockchain,
        p2p
    });

    // 4. 稍作延迟后自动连接启动参数指定的邻居节点
    if (qidongCanshu.linjuLiebiao.length > 0) {
        setTimeout(() => {
            qidongCanshu.linjuLiebiao.forEach((linju) => {
                const [host, port] = linju.split(':');
                if (host && port) {
                    p2p.connectToPeer(host, Number(port));
                }
            });
        }, 500);
    }
}