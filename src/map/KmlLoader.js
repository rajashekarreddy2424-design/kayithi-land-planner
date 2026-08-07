import omnivore from "leaflet-omnivore"
import FeatureRepository from "../store/FeatureRepository";

import { classifyFeature } from "../services/ClassificationService"

import { calculateArea } from "../services/AreaService"

export async function loadProject(map){

    return new Promise(resolve=>{

        const summary={

            boundary:0,

            shares:0,

            undivided:0,

            otherOwners:0,

            roads:0,

            unknown:0,

            features:[]

        }

        const layer=omnivore.kml("/latest.kml")

        layer.on("ready",function(){

            layer.eachLayer(l=>{

                const feature=l.feature

                if(!feature)
                    return

                const type=classifyFeature(feature.properties)

                const area=calculateArea(feature)

                summary.features.push({

                    name:feature.properties?.name,

                    type,

                    area

                })
                FeatureRepository.add({

    id: crypto.randomUUID(),

    name: feature.properties?.name || "Unnamed",

    type,

    area,

    geometry: feature.geometry,

    properties: feature.properties,

    layer: l

});

                switch(type){

                    case "BOUNDARY":
                        summary.boundary+=area
                        break

                    case "SHARE":
                        summary.shares+=area
                        break

                    case "OTHER_OWNER":
                        summary.otherOwners+=area
                        break

                    case "UNDIVIDED":
                        summary.undivided+=area
                        break

                    default:
                        summary.unknown+=area

                }

            })

            console.log("========== FEATURE REPOSITORY ==========");

    console.table(FeatureRepository.summary());

    console.log(FeatureRepository.getAll());
            resolve(summary)

        })

        layer.addTo(map)

    })

}