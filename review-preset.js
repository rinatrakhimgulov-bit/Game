// A12: an authored review recipe, independent of the control baseline.
// Presets are proposals for artistic acceptance, not automatic quality claims.
export const clinicReview=Object.freeze({
 floor:.73,'frame-span':1.20,crop:60,'depth-amount':.15,'camera-x':0,'camera-y':0,
 fog:.18,rays:.12,glow:.14,reflection:.53,roughness:.80,'light-mix':.35,
 rain:.72,smoke:.06,ash:0,embers:0,wind:.25,
 'volume-smoke':.48,'volume-beam':.38,'surface-wetness':.8,'fixture-light':.42,
 'prop-x':-.91,'prop-z':.8
});
export function reviewPreset(tier,art=false){
 if(!['high','mobile'].includes(tier))throw Error('Unknown review tier');
 return {tier,values:{...clinicReview,...(tier==='mobile'?{fog:.15,reflection:.42,'volume-smoke':.38,'volume-beam':.28,rain:.58}: {}),...(art?{floor:.82,'depth-amount':0,fog:.12,rays:.10,glow:.10,'frame-span':1.00,'light-mix':.22,'fixture-light':.25}: {})},
 quality:tier,performance:tier==='mobile'?'balanced':'full',geometry:art?'off':'clinic',art};
}
