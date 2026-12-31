// One footer structure for every page and language. Labels are the only variants.
const labels={
 en:{line:'Free chess for everyone. Play, learn, explore.',groups:[['Play','New game','Bots','Watch live'],['Learn','Training','Tutorial','Analysis'],['About','Credits','Terms','Privacy']]},
 es:{line:'Ajedrez gratis para todos. Juega, aprende, explora.',groups:[['Jugar','Nueva partida','Bots','En vivo'],['Aprender','Entrenar','Tutorial','Análisis'],['Sitio','Créditos','Términos','Privacidad']]},
 zh:{line:'人人免费的国际象棋。对弈、学习、探索。',groups:[['对弈','寻找对局','人机对弈','观战'],['学习','训练','教程','分析'],['关于','致谢','条款','隐私']]}
};
const routes=[['lobby','easy','lobby?mode=watch'],['training','training/tutorial','analysis'],['credits','terms','privacy']];
module.exports=language=>{
 const l=labels[language]?language:'en',t=labels[l];
 return `<footer class="site-footer"><div class="footer-brand"><a class="header-brand" href="/${l}" aria-label="ChessiL">Chess<span>iL</span></a><p>${t.line}</p></div>${t.groups.map(([name,...links],i)=>`<nav aria-label="${name}"><strong>${name}</strong>${links.map((label,j)=>`<a href="/${l}/${routes[i][j]}">${label}</a>`).join('')}</nav>`).join('')}</footer>`;
};
