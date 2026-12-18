export interface ProductPriceRecord{
    name:string;
    displayedPrice:string;
    priceInCents:number;
}


export function parsePriceToCents(displayedPrice:string):number | null{
    const normalized=displayedPrice.trim();

    if(normalized.length===0){
        return null;
    }

    const numericText=normalized.replace(/[^0-9.]/g,'');
    if(!/^\d+(?:\.\d{1,2})?$/.test(numericText)){
        return null;
    }


    const [dollars,cents='']=numericText.split('.');
    const centsPart=cents.padEnd(2,'0').slice(0,2);

    return (Number(dollars)*100)+Number(cents);
}


export function parsePricesToCents(displayedPrice:readonly string[]):Array<number | null>{
    return displayedPrice.map(parsePriceToCents);
}


export function isDescendingPriceOrder(priceInCents:ReadonlyArray<number | null>):boolean{

    if(priceInCents.length===0){
        return false;
    }

    for(let index=0;index<priceInCents.length-1;index+=1){
        const currentprice=priceInCents[index];
        const nextPrice=priceInCents[index+1];

        if(currentprice=== null || nextPrice===null || currentprice<nextPrice){
            return false;
        }
    }

    return true;

}


export function findDuplicateNames(names:readonly string[]):string[]{
    
    const seen=new Set<string>();
    const duplicates=new Set<string>();

    for(const name of names){
        if(seen.has(name)){
            duplicates.add(name);
        }
        seen.add(name);
    }

    return [...duplicates].sort();

}

export function findMissingNames(beforeNames:readonly string[],afterNames:readonly string[]):string[]{
    const afterNameSet=new Set(afterNames);

    return [...new Set(beforeNames)].filter(name=>!afterNameSet.has(name)).sort();
}


export function formatCents(cents:number):string{
    return `${Math.floor(cents/100)}.${String(cents%100).padStart(2,'0')}`;
}