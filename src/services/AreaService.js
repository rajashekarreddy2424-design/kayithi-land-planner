import * as turf from "@turf/turf"

export function calculateArea(feature) {

    try {

        const sqm = turf.area(feature)

        const acres = sqm * 0.000247105

        return acres

    } catch (e) {

        return 0

    }

}

export function round(value){

    return Number(value.toFixed(2))

}