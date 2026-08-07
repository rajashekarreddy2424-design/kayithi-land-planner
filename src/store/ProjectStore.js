class ProjectStore {

    constructor() {

        this.reset();

    }

    reset() {

        this.project = {

            metadata: {

                name: "Kayithi Land Planner",

                version: "2.0"

            },

            boundary: null,

            shares: [],

            undivided: [],

            otherOwners: [],

            roads: [],

            wells: [],

            borewells: [],

            trees: [],

            houses: [],

            unknown: [],

            summary: {

                boundaryArea: 0,

                familyArea: 0,

                existingArea: 0,

                undividedArea: 0,

                otherOwnerArea: 0,

                unknownArea: 0,

                roadLength: 0

            }

        };

    }

    setBoundary(feature) {

        this.project.boundary = feature;

    }

    addFeature(type, feature) {

        if (!this.project[type]) {

            console.warn("Unknown feature type:", type);

            return;

        }

        this.project[type].push(feature);

    }

    updateSummary(summary) {

        this.project.summary = {

            ...this.project.summary,

            ...summary

        };

    }

    getSummary() {

        return this.project.summary;

    }

    getProject() {

        return this.project;

    }

    getShares() {

        return this.project.shares;

    }

    getRoads() {

        return this.project.roads;

    }

    getOtherOwners() {

        return this.project.otherOwners;

    }

    getUndivided() {

        return this.project.undivided;

    }

}

export default new ProjectStore();