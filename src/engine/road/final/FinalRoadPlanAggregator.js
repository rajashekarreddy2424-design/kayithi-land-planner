class FinalRoadPlanAggregator {

    /*
     * ============================================================
     * PARTITIONS
     * ============================================================
     */

    normalizePartitions(
        partitions
    ) {

        if (
            !Array.isArray(
                partitions
            )
        ) {

            return [];

        }


        return partitions.map(
            (
                region,
                index
            ) => ({

                shareNumber:
                    index + 1,

                regionId:
                    region?.id ??
                    region?.regionId ??
                    `SHARE-${index + 1}`,

                geometry:
                    region?.geometry ??
                    null,

                usableArea:
                    Number(
                        region?.usableArea || 0
                    ),

                targetArea:
                    Number(
                        region?.targetArea || 0
                    ),

                sharesRequired:
                    Number(
                        region?.sharesRequired || 1
                    ),

                depth:
                    Number(
                        region?.depth || 0
                    )

            })
        );

    }


    /*
     * ============================================================
     * ROADS
     * ============================================================
     */

    normalizeRoads(
        cleanupAnalysis
    ) {

        const segments =
            cleanupAnalysis
                ?.segments || [];


        return segments.map(
            (
                segment,
                index
            ) => ({

                id:
                    segment
                        ?.properties
                        ?.id ??
                    `ROAD-${index + 1}`,

                regionId:
                    segment
                        ?.properties
                        ?.regionId ??
                    null,

                geometry:
                    segment?.feature ??
                    null,

                coordinates:
                    segment?.coordinates ??
                    [],

                lengthMeters:
                    Number(
                        segment?.lengthMeters || 0
                    )

            })
        );

    }


    /*
     * ============================================================
     * ACCESS
     * ============================================================
     */

    normalizeAccess(
        accessAnalysis
    ) {

        const shares =
            accessAnalysis
                ?.shares || [];


        return shares.map(
            (
                access,
                index
            ) => ({

                shareNumber:
                    Number(
                        access?.shareNumber ??
                        index + 1
                    ),

                regionId:
                    access?.regionId ??
                    null,

                accessible:
                    Boolean(
                        access?.accessible
                    ),

                accessType:
                    access?.bestAccessType ??
                    null,

                roadSegmentId:
                    access?.bestSegmentId ??
                    null,

                distanceMeters:
                    access?.bestDistanceMeters ??
                    null,

                roadCoordinate:
                    access?.bestRoadCoordinate ??
                    null,

                boundaryCoordinate:
                    access?.bestBoundaryCoordinate ??
                    null,

                candidateCount:
                    Number(
                        access?.candidateCount || 0
                    )

            })
        );

    }


    /*
     * ============================================================
     * ACCESS CONNECTORS
     * ============================================================
     */

    normalizeAccessConnectors(
        accessAnalysis
    ) {

        return (
            accessAnalysis
                ?.accessConnectors || []
        ).map(
            (
                connector,
                index
            ) => ({

                id:
                    connector
                        ?.properties
                        ?.id ??
                    `ACCESS-${index + 1}`,

                geometry:
                    connector,

                regionId:
                    connector
                        ?.properties
                        ?.regionId ??
                    null,

                shareNumber:
                    connector
                        ?.properties
                        ?.shareNumber ??
                    null,

                accessType:
                    connector
                        ?.properties
                        ?.accessType ??
                    null,

                roadSegmentId:
                    connector
                        ?.properties
                        ?.roadSegmentId ??
                    null,

                distanceMeters:
                    connector
                        ?.properties
                        ?.distanceMeters ??
                    0

            })
        );

    }


    /*
     * ============================================================
     * TOPOLOGY
     * ============================================================
     */

    normalizeTopology(
        topologyAnalysis
    ) {

        if (
            !topologyAnalysis
        ) {

            return {

                valid:
                    null,

                status:
                    "NOT_AVAILABLE",

                coveredShares:
                    [],

                expectedShares:
                    0,

                graphNodes:
                    0,

                graphEdges:
                    0,

                connectedComponents:
                    0,

                duplicateSegments:
                    0,

                isolatedSegments:
                    0,

                futureShare6Access:
                    null,

                errors:
                    []

            };

        }


        return {

            valid:
                Boolean(
                    topologyAnalysis?.valid
                ),

            status:
                topologyAnalysis
                    ?.status ??
                null,

            coveredShares:
                topologyAnalysis
                    ?.coveredShares ??
                [],

            expectedShares:
                Number(
                    topologyAnalysis
                        ?.expectedShares || 0
                ),

            graphNodes:
                Number(
                    topologyAnalysis
                        ?.graphNodes || 0
                ),

            graphEdges:
                Number(
                    topologyAnalysis
                        ?.graphEdges || 0
                ),

            connectedComponents:
                Number(
                    topologyAnalysis
                        ?.connectedComponents || 0
                ),

            duplicateSegments:
                Number(
                    topologyAnalysis
                        ?.duplicateSegments || 0
                ),

            isolatedSegments:
                Number(
                    topologyAnalysis
                        ?.isolatedSegments || 0
                ),

            futureShare6Access:
                topologyAnalysis
                    ?.futureShare6Access ??
                null,

            errors:
                topologyAnalysis
                    ?.errors ??
                []

        };

    }


    /*
     * ============================================================
     * FUTURE SHARE 6
     * ============================================================
     */

    normalizeFutureShare6(
        accessAnalysis
    ) {

        const future =
            accessAnalysis
                ?.futureShare6;


        if (
            !future
        ) {

            return {

                applicable:
                    true,

                accessible:
                    false,

                status:
                    "NOT_AVAILABLE"

            };

        }


        return {

            applicable:
                Boolean(
                    future?.applicable
                ),

            accessible:
                Boolean(
                    future?.accessible
                ),

            status:
                future?.status ??
                null,

            shareNumber:
                6,

            regionId:
                future?.regionId ??
                null,

            preferredPieceCount:
                Number(
                    future
                        ?.preferredPieceCount ??
                    1
                ),

            maximumPieceCount:
                Number(
                    future
                        ?.maximumPieceCount ??
                    2
                ),

            accessSegmentId:
                future?.accessSegmentId ??
                null,

            accessDistanceMeters:
                future?.accessDistanceMeters ??
                null

        };

    }


    /*
     * ============================================================
     * TOTALS
     * ============================================================
     */

    buildTotals({
        partitions,
        roads,
        access,
        accessConnectors
    }) {

        const accessibleShares =
            access.filter(
                item =>
                    item.accessible
            ).length;


        const totalRoadLengthMeters =
            roads.reduce(
                (
                    total,
                    road
                ) =>
                    total +
                    Number(
                        road.lengthMeters || 0
                    ),
                0
            );


        return {

            partitionCount:
                partitions.length,

            roadSegmentCount:
                roads.length,

            accessCount:
                access.length,

            accessibleShareCount:
                accessibleShares,

            inaccessibleShareCount:
                Math.max(
                    0,
                    partitions.length -
                    accessibleShares
                ),

            accessConnectorCount:
                accessConnectors.length,

            totalRoadLengthMeters

        };

    }


    /*
     * ============================================================
     * FINAL VALIDATION
     * ============================================================
     */

    validate({
        partitions,
        roads,
        access,
        accessConnectors,
        futureShare6
    }) {

        const errors = [];


        if (
            partitions.length === 0
        ) {

            errors.push(
                "NO_PARTITIONS"
            );

        }


        if (
            roads.length === 0
        ) {

            errors.push(
                "NO_ROADS"
            );

        }


        const inaccessibleShares =
            access.filter(
                item =>
                    !item.accessible
            );


        if (
            inaccessibleShares.length > 0
        ) {

            errors.push(
                "PARTITIONS_WITHOUT_ACCESS"
            );

        }


        if (
            accessConnectors.length === 0
        ) {

            errors.push(
                "NO_ACCESS_CONNECTORS"
            );

        }


        if (
            !futureShare6?.accessible
        ) {

            errors.push(
                "FUTURE_SHARE_6_NO_ACCESS"
            );

        }


        return {

            valid:
                errors.length === 0,

            status:
                errors.length === 0
                    ? "FINAL_ROAD_PLAN_READY"
                    : "FINAL_ROAD_PLAN_HAS_ERRORS",

            errors

        };

    }


    /*
     * ============================================================
     * BUILD FINAL PLAN
     * ============================================================
     */

    build({
        partitions = [],
        cleanupAnalysis = null,
        accessAnalysis = null,
        topologyAnalysis = null
    }) {

        const normalizedPartitions =
            this.normalizePartitions(
                partitions
            );


        const roads =
            this.normalizeRoads(
                cleanupAnalysis
            );


        const access =
            this.normalizeAccess(
                accessAnalysis
            );


        const accessConnectors =
            this.normalizeAccessConnectors(
                accessAnalysis
            );


        const topology =
            this.normalizeTopology(
                topologyAnalysis
            );


        const futureShare6 =
            this.normalizeFutureShare6(
                accessAnalysis
            );


        const totals =
            this.buildTotals({

                partitions:
                    normalizedPartitions,

                roads,

                access,

                accessConnectors

            });


        const validation =
            this.validate({

                partitions:
                    normalizedPartitions,

                roads,

                access,

                accessConnectors,

                futureShare6

            });


        return {

            version:
                "V2.6",

            type:
                "FINAL_ROAD_PLAN",

            status:
                validation.status,

            valid:
                validation.valid,

            partitions:
                normalizedPartitions,

            roads,

            access,

            accessConnectors,

            topology,

            futureShare6,

            totals,

            validation

        };

    }


    analyze(
        input
    ) {

        return this.build(
            input
        );

    }


    analyzePlan(
        input
    ) {

        return this.build(
            input
        );

    }

}


export default
    new FinalRoadPlanAggregator();