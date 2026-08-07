class FeatureRepository {

    constructor() {
        this.clear();
    }

    clear() {
        this.features = [];
    }

    add(feature) {
        this.features.push(feature);
    }

    getAll() {
        return this.features;
    }

    getByType(type) {
        return this.features.filter(f => f.type === type);
    }

    getByName(name) {
        return this.features.find(f => f.name === name);
    }

    getCount(type) {
        return this.getByType(type).length;
    }

    summary() {

        return {

            boundary: this.getCount("BOUNDARY"),

            shares: this.getCount("SHARE"),

            undivided: this.getCount("UNDIVIDED"),

            otherOwners: this.getCount("OTHER_OWNER"),

            roads: this.getCount("ROAD"),

            borewells: this.getCount("BOREWELL"),

            wells: this.getCount("WELL"),

            trees: this.getCount("TREE"),

            unknown: this.getCount("UNKNOWN")

        };

    }

}

export default new FeatureRepository();