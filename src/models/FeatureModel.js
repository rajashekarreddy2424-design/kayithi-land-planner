export default class FeatureModel {

    constructor(data = {}) {

        this.id = data.id || crypto.randomUUID();

        this.name = data.name || "";

        this.type = data.type || "";

        this.area = data.area || 0;

        this.perimeter = data.perimeter || 0;

        this.geometry = data.geometry || null;

        this.properties = data.properties || {};

    }

}