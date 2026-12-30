export function applyHistoricalDate(entry,data,form){
 if(entry.date>=data.startDate){delete entry.includedInOpeningBalance;return entry;}
 const effect=form.get('history-balance-effect');
 if(!['included','adjust'].includes(effect))throw Error('Indica si este movimiento anterior ya estaba incluido en el saldo de referencia.');
 entry.includedInOpeningBalance=effect==='included';return entry;
}
export function bindHistoricalDate({data,ui,dateName,typeName,existing={}}){
 const date=document.querySelector(`[name="${dateName}"]`),type=typeName?document.querySelector(`[name="${typeName}"]`):null,target=document.querySelector('#history-balance-fields');
 if(!date||!target)return;
 const refresh=()=>{const previous=target.querySelector('[name="history-balance-effect"]')?.value;
  if(!date.value||date.value>=data.startDate){target.innerHTML='';return;}
  const expense=!type||type.value==='expense';
  target.innerHTML=`<div class="historical-balance"><h3>Movimiento anterior al saldo de referencia</h3><p class="field-help">El saldo indicado para el ${ui.esc(data.startDate)} es ${ui.money(data.openingBalance)}. Elige cómo afecta este movimiento para completar el historial.</p>`+ui.select('history-balance-effect','¿Ya estaba incluido en ese saldo?', [['included','Sí, solo completar el historial'],['adjust',expense?'No, descontarlo también del saldo':'No, sumarlo también al saldo']],previous||(existing.includedInOpeningBalance===false?'adjust':'included'))+'<p class="field-help">Si ese era el saldo real del banco en esa fecha, normalmente ya incluye los movimientos anteriores.</p></div>';
 };
 date.addEventListener('change',refresh);type?.addEventListener('change',refresh);refresh();
}
