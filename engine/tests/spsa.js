// SPSA as on Fishtest. Each parameter line is "name, value, min, max, c_end, r_end".
// At iteration k of N: c_k = c_end·N^γ / k^γ and a_k = r_end·c_end²·(A+N)^α / (A+k)^α.
// One engine plays θ + c_k·δ, the other θ − c_k·δ, with δ = ±1 per parameter.
// After each color-reversed pair, θ += a_k / c_k · (wins − losses) · δ.
const alpha = .602, gamma = .101;

function parse(text) {
  const params = String(text).split('\n').map(line=>line.trim()).filter(Boolean).map(line=>{
    const fields = line.split(',').map(field=>field.trim());
    const [name,...rest] = fields;
    const [value,min,max,c_end,r_end] = rest.map(Number);
    if (fields.length!==6 || !/^[\w:.[\]]{1,64}$/.test(name) || !rest.every(field=>field!=='' && Number.isFinite(Number(field))) ||
        !(min<max) || value<min || value>max || !(c_end>0) || !(r_end>0))
      throw Error('Use one "name, value, min, max, c_end, r_end" line per parameter: '+line.slice(0,80));
    return {name,start:value,theta:value,min,max,c_end,r_end};
  });
  if (!params.length || params.length>200) throw Error('Enter between 1 and 200 parameters');
  if (new Set(params.map(p=>p.name)).size!==params.length) throw Error('Parameter names must be unique');
  return params;
}

function create(params,pairs) {
  return {A:Math.round(pairs/10),alpha,gamma,params,history:[[0,...params.map(p=>p.theta)]]};
}

function perturb(spsa,pairs,k) {
  return spsa.params.map(p=>({c:p.c_end*(pairs/k)**gamma,flip:Math.random()<.5 ? -1 : 1}));
}

// UCI spin options take integers.
const clamp = (p,x) => Math.min(p.max,Math.max(p.min,x));
function values(spsa,perturbation,sign) {
  return Object.fromEntries(spsa.params.map((p,i)=>[p.name,Math.round(clamp(p,p.theta+sign*perturbation[i].c*perturbation[i].flip))]));
}

function update(spsa,perturbation,pairs,k,result) {
  spsa.params.forEach((p,i)=>{
    const {c,flip} = perturbation[i];
    const a = p.r_end*p.c_end**2*((spsa.A+pairs)/(spsa.A+k))**alpha;
    p.theta = clamp(p,p.theta+a/c*result*flip);
  });
  // Keep about two hundred points for the chart.
  if (k%Math.max(1,Math.floor(pairs/200))===0 || k===pairs)
    spsa.history.push([k,...spsa.params.map(p=>Math.round(p.theta*1000)/1000)]);
}

module.exports = {parse,create,perturb,values,update};
