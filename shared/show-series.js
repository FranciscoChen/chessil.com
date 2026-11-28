const series = [
  {
    id: 'v6-gate7', title: 'V6 Gate 7 vs. Stockfish dev',
    hybrid: '71bae4ec', parent: '88337401', hybridName: 'ChessiL Hybrid V6',
    sourceRevision: '1039298bf4cba98a9022d37f3d86c4672e86ebfb',
    sources: {
      hybrid: 'https://github.com/FranciscoChen/chessil.com/tree/1039298bf4cba98a9022d37f3d86c4672e86ebfb',
      parent: 'https://github.com/official-stockfish/Stockfish/tree/88337401b7a4d5724611cd1ac32bdacf9e778ebd',
      policy: 'https://github.com/FranciscoChen/chessil.com/blob/0bcaa5340399f5de9b475997f5fc61fab03d968e/engine/match-builds/v6-gate7/test91.policy',
      evaluation: 'https://tests.stockfishchess.org/api/nn/nn-684d0e60e71d.nnue'
    },
    builds: [
      'hybrid:fe47262d392127e4345e8718045865ddc9aab8ebacac8e18050034021e3fd26b',
      'stockfish:e0e10b0c0f4de847c7551e5057b7ac5cc7dac36c85f85fa50ff1dafc5d8fa051'
    ],
    policy: '4c8a91a76504a8e545582018a6469a1548351749908bdf7a941d0d358020cb72'
  },
  {
    id: 'v5-depth-six', title: 'V5 Depth Six vs. Stockfish dev',
    hybrid: '2ffd877d', parent: 'ff3a6c50', hybridName: 'ChessiL Hybrid V5',
    sources: {
      hybrid: 'https://github.com/FranciscoChen/stockfish-hybrid-v5/tree/1d6489069fc04558f2d03ca34e7dc17655ed405d',
      parent: 'https://github.com/official-stockfish/Stockfish/tree/ff3a6c508ed731f0dcf253f4ddf646df19a62f84'
    },
    builds: [
      'hybrid:46a0bd48ad6ffa0b0c36acca287bedb2328df7120fd9f4000b7f6b020ea057fc',
      'stockfish:b75d83809713b2b5072e204e232ed7820089a109b4bce40e19665e065118cc12'
    ],
    policy: '7a702165ba92072006f99708a16aeb60508130d9044412a17a29ad526b04008e'
  }
];
const [latest,previous] = series;
const select = id => series.find(item=>item.id===id) || latest;
module.exports = {series,latest,previous,select};
