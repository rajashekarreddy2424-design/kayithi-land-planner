import FeatureRepository
    from "../store/FeatureRepository";

import LandClassifier
    from "./classification/LandClassifier";

import GeometryEngine
    from "./geometry/GeometryEngine";

import RoadAnalysis
    from "./analysis/RoadAnalysis";

import WaterAnalysis
    from "./analysis/WaterAnalysis";


class LandAnalysisEngine {

    analyze() {

        const rawFeatures =
            FeatureRepository.getAll();

        /*
         * First classify every feature.
         */

        const features =
            rawFeatures.map(
                raw => {

                    const type =
                        raw.type ||
                        LandClassifier.classify(
                            raw
                        );

                    const area =
                        this.calculateArea(
                            raw,
                            type
                        );

                    return {

                        ...raw,

                        type,

                        calculatedArea:
                            area

                    };

                }
            );


        /*
         * Separate features.
         */

        const boundary =
            features.filter(
                f => f.type === "BOUNDARY"
            );

        const shares =
            features.filter(
                f => f.type === "SHARE"
            );

        const undivided =
            features.filter(
                f => f.type === "UNDIVIDED"
            );

        const otherOwners =
            features.filter(
                f => f.type === "OTHER_OWNER"
            );

        const roads =
            features.filter(
                f => f.type === "ROAD"
            );

        const wells =
            features.filter(
                f =>
                    f.type === "WELL" ||
                    f.type === "BOREWELL"
            );

        const borewells =
            features.filter(
                f =>
                    f.type === "BOREWELL"
            );

        const trees =
            features.filter(
                f => f.type === "TREE"
            );


        /*
         * Calculate land totals.
         */

        const totalBoundaryArea =
            this.sumArea(boundary);

        const existingShareArea =
            this.sumArea(shares);

        const undividedArea =
            this.sumArea(undivided);

        const otherOwnerArea =
            this.sumArea(otherOwners);


        /*
         * Family usable land.
         *
         * Other-owner land is excluded.
         */

        const familyArea =
            Math.max(
                0,
                totalBoundaryArea -
                otherOwnerArea
            );


        /*
         * Reconciliation.
         */

        const accountedArea =
            existingShareArea +
            undividedArea +
            otherOwnerArea;

        const difference =
            totalBoundaryArea -
            accountedArea;


        /*
         * Parcel road analysis.
         */

        const parcelRecords =
            shares.map(
                share => ({

                    id: share.id,

                    name: share.name,

                    feature: share

                })
            );


        const roadAccess =
            RoadAnalysis.analyzeParcels(
                parcelRecords,
                roads.map(
                    road => ({

                        id: road.id,

                        name: road.name,

                        feature: road

                    })
                )
            );


        /*
         * Water analysis.
         */

        const waterResources =
            wells.map(
                well => ({

                    id: well.id,

                    name: well.name,

                    type: well.type,

                    feature: well

                })
            );


        const waterAccess =
            WaterAnalysis.analyzeParcels(
                parcelRecords,
                waterResources
            );


        /*
         * Final analysis object.
         */

        const analysis = {

            version: "2.0",

            generatedAt:
                new Date().toISOString(),

            features,

            boundary,

            shares,

            undivided,

            otherOwners,

            roads,

            wells,

            borewells,

            trees,

            totals: {

                totalBoundaryArea,

                familyArea,

                existingShareArea,

                undividedArea,

                otherOwnerArea,

                accountedArea,

                difference

            },

            roadAnalysis: {

                parcels:
                    roadAccess,

                connectedCount:
                    roadAccess.filter(
                        r =>
                            r.roadConnected
                    ).length,

                disconnectedCount:
                    roadAccess.filter(
                        r =>
                            !r.roadConnected
                    ).length

            },

            waterAnalysis: {

                parcels:
                    waterAccess

            },

            plannerInputs: {

                familyArea,

                existingShareArea,

                undividedArea,

                otherOwnerArea,

                existingShares:
                    shares,

                availableUndividedLand:
                    undivided,

                existingRoads:
                    roads,

                waterResources:
                    wells,

                trees

            }

        };


        return analysis;
    }


    calculateArea(
        feature,
        type
    ) {

        /*
         * Roads, wells and trees generally don't
         * represent agricultural area.
         */

        if (
            type === "ROAD" ||
            type === "WELL" ||
            type === "BOREWELL" ||
            type === "TREE"
        ) {
            return 0;
        }

        return Number(
            feature.area ||
            feature.calculatedArea ||
            GeometryEngine.areaAcres(
                feature
            ) ||
            0
        );

    }


    sumArea(features) {

        return features.reduce(
            (total, feature) =>
                total +
                Number(
                    feature.calculatedArea || 0
                ),
            0
        );

    }


    printReport(analysis) {

        console.log(
            "======================================"
        );

        console.log(
            "KAYITHI LAND ANALYSIS"
        );

        console.log(
            "======================================"
        );

        console.table({

            "Boundary Acres":
                analysis.totals.totalBoundaryArea
                    .toFixed(3),

            "Family Acres":
                analysis.totals.familyArea
                    .toFixed(3),

            "Existing Share Acres":
                analysis.totals.existingShareArea
                    .toFixed(3),

            "Undivided Acres":
                analysis.totals.undividedArea
                    .toFixed(3),

            "Other Owner Acres":
                analysis.totals.otherOwnerArea
                    .toFixed(3),

            "Accounted Acres":
                analysis.totals.accountedArea
                    .toFixed(3),

            "Difference Acres":
                analysis.totals.difference
                    .toFixed(3)

        });


        console.log(
            "Road Access"
        );

        console.table(
            analysis.roadAnalysis.parcels
        );


        console.log(
            "Water Resources"
        );

        console.table(
            analysis.waterAnalysis.parcels
        );

        console.log(
            "FULL LAND ANALYSIS:",
            analysis
        );

    }

}


export default new LandAnalysisEngine();