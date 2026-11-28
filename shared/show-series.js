const series = [
  {
    id: 'v6-gate7', title: 'V6 Gate 7 vs. Stockfish dev',
    hybrid: '71bae4ec', parent: '88337401',
    builds: [
      'hybrid:fe47262d392127e4345e8718045865ddc9aab8ebacac8e18050034021e3fd26b',
      'stockfish:e0e10b0c0f4de847c7551e5057b7ac5cc7dac36c85f85fa50ff1dafc5d8fa051'
    ],
    policy: '4c8a91a76504a8e545582018a6469a1548351749908bdf7a941d0d358020cb72'
  },
  {
    id: 'v5-depth-six', title: 'V5 Depth Six vs. Stockfish dev',
    hybrid: '2ffd877d', parent: 'ff3a6c50',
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
