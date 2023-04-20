export {group as default, Student}

class group {
    name:string
    elements:Array<Student>
    listOfMarkers:{[key:number]:number}
    constructor(name:string){
        this.name = name
        this.elements = []
        this.listOfMarkers = {}
    }
    size(){
        return this.elements.length;
    }
    addElement(name:string,markerId:number){
        let student = new Student(name,this.name,markerId)
        this.elements.push(student)
    }
    removeElement(id:number){
        this.elements.splice(id,1)
    }
    setListByMarkers(){
        this.listOfMarkers = {};
        for(const id in this.elements){
            this.listOfMarkers[Number(this.elements[id].marker)] = Number(id);
        }
    }
    getElementById(id:number){
        if(this.listOfMarkers[id]!==undefined){
            return this.elements[this.listOfMarkers[id]];
        } else{
            return false
        }
    }
    static import(textContent:string){
        if(textContent === "")return false;
        let listOfLines = textContent.split(/[\r\n]+/g)
        type obj = Record<string,group>
        const groupsList: obj = {}
        let markerIds = {import:1};
        for(const line of listOfLines){
            const fields = line.split(/\t/g)
            if(fields.length === 1){
                // onlyname
                if(groupsList.import === undefined){
                    groupsList.import = new group("import")
                }
                groupsList.import.addElement(fields[0].trim(),markerIds.import++)
            } else if(fields.length === 2){
                // markerid + name
                if(groupsList.import === undefined){
                    groupsList.import = new group("import")
                }
                let markerId = fields[0],name=fields[1].trim()
                if(Number(fields[0])===0){
                    markerId = fields[1]
                    name = fields[0].trim()
                }
                groupsList.import.addElement(name,Number(markerId))
            } else if(fields.length === 3){
                // markerId + name + groupName
                let markerId = Number(fields[0]), name=fields[1].trim(), groupName=fields[2].trim()
                if(groupsList[groupName]===undefined){
                    groupsList[groupName] = new group(groupName)
                }
                groupsList[groupName].addElement(name,markerId)
            }
        }
        for(const aGroup in groupsList){
            groupsList[aGroup].setListByMarkers()
        }
        return groupsList
    }
}

class Student {
    _name:string
    groups:[group:string]
    _marker:number
    /**
     * 
     * @param {String} name 
     * @param {String} group 
     * @param {Integer} markerId
     */
    constructor(name:string, group:string, markerId:number){
        this._name = name
        this.groups = [group]
        this._marker = markerId || 0
    }
    get name(){
        return this._name
    }
    set name(name){
        this._name = name
    }
    get marker(){
        return this._marker
    }
    set marker(id){
        this._marker = id
    }
    addToGroup(group:string){
        if(this.groups.indexOf(group)<0){
            this.groups.push(group)
        } else return false
    }
    removeFromGroup(group:string){
        let groupid = this.groups.indexOf(group)
        if(groupid>-1){
            this.groups.splice(groupid,1)
        } else return false
    }
}