export function parseCartBadgeCount(displayedCount:string | null):number{
    if(displayedCount === null || displayedCount.trim().length===0){
        return 0;
    }

    const normalized=displayedCount.trim();
    if(!/^\d+$/.test(normalized)){
        throw new Error(`Invalid cart badge count:"${displayedCount}"`);
    }

    return Number(normalized);
}