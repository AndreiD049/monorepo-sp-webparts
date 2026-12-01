import { Caching, SPFI } from 'sp-preset';
import AppraisalsWebPart from '../AppraisalsWebPart';
import { IUser } from './IUser';

export interface IUserGroup {
    Id: string;
    LoginName: string;
    OwnerTitle: string;
    Title: string;
    IsHiddenInUI?: boolean;
}

export default class GroupService {
    private sp: SPFI;

    constructor() {
        this.sp = AppraisalsWebPart.SPBuilder.getSP(
            AppraisalsWebPart.RootUrl
        ).using(Caching());
    }
    async getUserGroups(): Promise<IUserGroup[]> {
        return this.sp.web.currentUser.groups();
    }

    async getGroupUsers(id: string): Promise<IUser[]> {
        return this.sp.web.siteGroups.getById(+id).users();
    }

    async getSiteGroups(): Promise<IUserGroup[]> {
        const groups: IUserGroup[] = await this.sp.web.siteGroups.select(
            'Id',
            'LoginName',
            'OwnerTitle',
            'Title',
            'IsHiddenInUI'
        )();
        return groups.filter((group) => this.isSelectableRootGroup(group));
    }

    async getUserSiteGroups(email: string): Promise<IUserGroup[]> {
        try {
            const user = this.sp.web.siteUsers.getByEmail(email);
            const groups: IUserGroup[] = await user.groups.select(
                'Id',
                'LoginName',
                'OwnerTitle',
                'Title',
                'IsHiddenInUI'
            )();
            return groups.filter((group) => this.isSelectableRootGroup(group));
        } catch {
            return [];
        }
    }

    private isSelectableRootGroup(group: IUserGroup): boolean {
        if (group.IsHiddenInUI) return false;

        const normalizedNames = [group.LoginName, group.Title]
            .filter((name): name is string => Boolean(name))
            .map((name) => name.toLowerCase().replace(/[^a-z0-9]/g, ''));

        return !normalizedNames.some(
            (name) =>
                name.indexOf('sharinglinks') > -1 ||
                name.indexOf('limitedaccess') > -1
        );
    }

    async addUserToGroup(groupId: number, loginName: string): Promise<void> {
        await this.sp.web.siteGroups.getById(groupId).users.add(loginName);
    }
}
