import { Caching, SPFI } from 'sp-preset';
import { SPHttpClient } from '@microsoft/sp-http';
import AppraisalsWebPart from '../AppraisalsWebPart';
import { IUser } from './IUser';

export interface IDirectoryUser {
    email: string;
    loginName: string;
    title: string;
}

interface IPeoplePickerEntity {
    DisplayText: string;
    Key: string;
    EntityData?: {
        AccountName?: string;
        Email?: string;
        Title?: string;
    };
}

export default class UserService {
    private sp: SPFI;

    constructor() {
        this.sp = AppraisalsWebPart.SPBuilder.getSP(AppraisalsWebPart.RootUrl).using(Caching());
    }
    
    async getCurrentUser(): Promise<IUser> {
        return this.sp.web.currentUser();
    }
    
    async getUserById(id: string): Promise<IUser> {
        return this.sp.web.siteUsers.getById(+id)();
    }

    async getSiteUsers() {
        return this.sp.web.siteUsers();
    }

    async searchDirectoryUsers(searchText: string): Promise<IDirectoryUser[]> {
        if (searchText.trim().length < 3) return [];

        const rootUrl = AppraisalsWebPart.RootUrl.replace(/\/$/, '');
        const response = await AppraisalsWebPart.SPHttpClient.post(
            `${rootUrl}/_api/SP.UI.ApplicationPages.ClientPeoplePickerWebServiceInterface.clientPeoplePickerSearchUser`,
            SPHttpClient.configurations.v1,
            {
                headers: {
                    Accept: 'application/json;odata=nometadata',
                    'Content-Type': 'application/json;odata=nometadata',
                },
                body: JSON.stringify({
                    queryParams: {
                        AllowEmailAddresses: true,
                        AllowMultipleEntities: false,
                        AllowOnlyEmailAddresses: true,
                        MaximumEntitySuggestions: 20,
                        PrincipalSource: 15,
                        PrincipalType: 1,
                        QueryString: searchText.trim(),
                    },
                }),
            }
        );

        if (!response.ok) {
            throw new Error(`User search failed (${response.status})`);
        }

        const responseData = await response.json();
        const peoplePickerValue =
            responseData?.value ??
            responseData?.ClientPeoplePickerSearchUser ??
            responseData?.d?.ClientPeoplePickerSearchUser ??
            responseData?.d?.clientPeoplePickerSearchUser ??
            responseData;
        const results: IPeoplePickerEntity[] =
            typeof peoplePickerValue === 'string'
                ? JSON.parse(peoplePickerValue)
                : Array.isArray(peoplePickerValue)
                    ? peoplePickerValue
                    : [];

        return results
            .filter((result) => Boolean(result.EntityData?.Email))
            .map((result) => ({
                email: result.EntityData.Email,
                loginName: result.EntityData.AccountName || result.Key,
                title: result.DisplayText || result.EntityData.Title || result.EntityData.Email,
            }))
            .filter(
                (user, index, users) =>
                    users.findIndex(
                        (item) =>
                            item.email.toLowerCase() === user.email.toLowerCase()
                    ) === index
            );
    }

    async getSiteUserByEmail(email: string) {
        try {
            return await this.sp.web.siteUsers.getByEmail(email)();
        } catch {
            return null;
        }
    }

    async ensureSiteUser(loginName: string) {
        return this.sp.web.ensureUser(loginName);
    }

    async getSiteGroups() {
        return this.sp.web.siteGroups();
    }
}
