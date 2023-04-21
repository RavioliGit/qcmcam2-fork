export {group as default, Student}

class group {
    name:string
    elements:{[key:number]:Student}
    _size:number
    constructor(name:string){
        this.name = name
        this.elements = []
        this._size = 0
    }
    get size(){
        return this._size;
    }
    addElement(name:string,markerId:number){
        let student = new Student(name,this.name,markerId)
        //this.elements.push(student)
        if(this.elements[markerId]===undefined)
            this.elements[markerId]=student;
        else
            console.log("Erreur de double")
        this._size++
    }
    removeElement(id:number){
        //this.elements.splice(id,1)
        delete this.elements[id];
        this._size--
    }
    getElementById(id:number){
        if(this.elements[id]!==undefined){
            return this.elements[id];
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
            if(fields.length === 1 && fields[0].trim()!==""){
                // onlyname
                if(groupsList.import === undefined){
                    groupsList.import = new group("import")
                }
                groupsList.import.addElement(fields[0].trim(),markerIds.import++)
            } else if(fields.length === 2 && fields[0].trim()!==""){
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