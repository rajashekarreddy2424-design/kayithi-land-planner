class ConstraintEngine {

    /**
     * Fixed features cannot be moved or partitioned.
     *
     * Examples:
     * - Other-owner land
     * - Property boundary
     * - Existing main roads
     */
    buildFixedConstraints({
        boundary = [],
        otherOwners = [],
        roads = []
    }) {

        return {

            boundary: boundary.map(
                feature =>
                    this.createConstraint(
                        feature,
                        "FIXED_BOUNDARY"
                    )
            ),

            otherOwners: otherOwners.map(
                feature =>
                    this.createConstraint(
                        feature,
                        "FIXED_OTHER_OWNER"
                    )
            ),

            roads: roads.map(
                feature =>
                    this.createConstraint(
                        feature,
                        "FIXED_EXISTING_ROAD"
                    )
            )

        };

    }


    /**
     * Existing family divisions are treated differently
     * depending on the plan.
     *
     * Plan A:
     *     strong constraint.
     *
     * Plan B:
     *     informational only.
     */
    buildShareConstraints(
        shares = []
    ) {

        return shares.map(
            share => ({

                id: share.id,

                name: share.name,

                type: "EXISTING_SHARE",

                feature: share,

                planA: {

                    preserveBoundary: true,

                    movable: false,

                    priority: "HIGH"

                },

                planB: {

                    preserveBoundary: false,

                    movable: true,

                    priority: "LOW"

                }

            })
        );

    }


    /**
     * Undivided land is the primary optimization
     * area for Plan A.
     */
    buildUndividedConstraints(
        undivided = []
    ) {

        return undivided.map(
            land => ({

                id: land.id,

                name: land.name,

                type: "OPTIMIZABLE_UNDIVIDED",

                feature: land,

                planA: {

                    available: true,

                    priority: "HIGH"

                },

                planB: {

                    available: true,

                    priority: "HIGH"

                }

            })
        );

    }


    /**
     * Wells and borewells are resources.
     *
     * They are NOT obstacles.
     *
     * Later the optimizer will use their distribution
     * when scoring candidate plans.
     */
    buildResourceConstraints(
        resources = []
    ) {

        return resources.map(
            resource => ({

                id: resource.id,

                name: resource.name,

                type: resource.type,

                feature: resource,

                role: "WATER_RESOURCE",

                weight: 1

            })
        );

    }


    /**
     * Trees are currently soft obstacles.
     *
     * We don't forbid a road from crossing a tree yet.
     * Instead we give them a penalty later.
     */
    buildTreeConstraints(
        trees = []
    ) {

        return trees.map(
            tree => ({

                id: tree.id,

                name: tree.name,

                type: "TREE",

                feature: tree,

                role: "SOFT_OBSTACLE",

                penalty: 1

            })
        );

    }

    buildHouseConstraints(
    houses = []
) {

    return houses.map(
        house => ({

            id: house.id,

            name: house.name,

            type: "HOUSE",

            feature: house,

            role: "FIXED_OBSTACLE",

            movable: false,

            roadThroughAllowed: false,

            landPartitionThroughAllowed: false,

            penalty: 1000

        })
    );

}

    /**
     * Create a standard constraint object.
     */
    createConstraint(
        feature,
        type
    ) {

        return {

            id: feature.id,

            name: feature.name,

            type,

            feature

        };

    }


    /**
     * Determine which existing parcels are
     * currently disconnected from roads.
     */
    calculateLandlockedParcels(
        parcels = [],
        roadAnalysis = []
    ) {

        const accessMap =
            new Map(
                roadAnalysis.map(
                    item => [
                        item.parcelId,
                        item.roadConnected
                    ]
                )
            );

        return parcels
            .filter(
                parcel =>
                    accessMap.get(
                        parcel.id
                    ) !== true
            )
            .map(
                parcel => ({

                    id: parcel.id,

                    name: parcel.name,

                    status: "LANDLOCKED"

                })
            );

    }


    /**
     * Build the complete constraint model.
     */
   buildConstraints({
    boundary = [],
    shares = [],
    undivided = [],
    otherOwners = [],
    roads = [],
    resources = [],
    trees = [],
    houses = [],
    roadAnalysis = []
}) {

        const fixed =
            this.buildFixedConstraints({
                boundary,
                otherOwners,
                roads
            });

        const existingShares =
            this.buildShareConstraints(
                shares
            );

        const optimizableLand =
            this.buildUndividedConstraints(
                undivided
            );

        const waterResources =
            this.buildResourceConstraints(
                resources
            );

        const treeConstraints =
            this.buildTreeConstraints(
                trees
            );

        const landlocked =
            this.calculateLandlockedParcels(
                shares,
                roadAnalysis
            );
            const houseConstraints =
    this.buildHouseConstraints(
        houses
    );

        return {

    fixed,

    existingShares,

    optimizableLand,

    waterResources,

    treeConstraints,

    houseConstraints,

    landlocked,

    rules: {

        planA: {

            preserveExistingShares: true,

            optimizeUndividedLand: true,

            reuseExistingRoads: true,

            allowNewInternalRoads: true,

            protectHouses: true

        },

        planB: {

            preserveExistingShares: false,

            optimizeEntireFamilyArea: true,

            reuseExistingRoads: true,

            allowNewInternalRoads: true,

            protectHouses: true

        }

    }

};

    }

}

export default new ConstraintEngine();