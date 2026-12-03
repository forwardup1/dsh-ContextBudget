/** Shared descriptor factory: only JSON strings cross the host boundary. */
export function remoteContribution(z) {
 const codec = {mode:'strict',typeSymbol:'dsh-context-budget#Json',create:()=>z.string(),jsonSchema:{type:'string'}};
 return {package:'dsh-context-budget',descriptors:[{id:'dsh-context-budget#contextBudget/request',namespace:'contextBudget',method:'request',service:'contextBudget',invocation:{kind:'direct'},parameters:[{name:'payload',wire:'payload',source:'json',codec}],result:codec}]};
}
