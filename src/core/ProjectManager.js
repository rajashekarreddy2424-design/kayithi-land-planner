import ProjectStore from "../store/ProjectStore";

class ProjectManager {

    initialize(summary) {

        ProjectStore.updateSummary({

            boundaryArea: summary.boundary,

            existingArea: summary.shares,

            undividedArea: summary.undivided,

            otherOwnerArea: summary.otherOwners,

            unknownArea: summary.unknown,

            familyArea:

                summary.boundary -

                summary.otherOwners

        });

        console.log("Project Initialized");

        console.table(ProjectStore.getSummary());

    }

}

export default new ProjectManager();