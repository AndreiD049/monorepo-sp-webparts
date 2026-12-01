import * as React from 'react';
import { createRoot, Root as ReactDomRoot } from 'react-dom/client';
import { Version } from '@microsoft/sp-core-library';
import {
    IPropertyPaneConfiguration,
    PropertyPaneCheckbox,
    PropertyPaneTextField,
} from '@microsoft/sp-property-pane';
import { BaseClientSideWebPart } from '@microsoft/sp-webpart-base';
import { SPHttpClient } from '@microsoft/sp-http';
import SPBuilder, { InjectHeaders } from 'sp-preset';

import * as strings from 'AppraisalsWebPartStrings';
import Root, { IRootProps } from './components/Root';
import AccessControl, {
    IUserGroupPermissions,
    setupAccessControl,
} from 'property-pane-access-control';

export interface IAppraisalsWebPartProps {
    permissions: IUserGroupPermissions;
    showOnlyLastPeriod: boolean;
    defaultFolderRole: string;
    defaultSupportEmails: string;
    defaultGroup: string;
	rootSiteUrl: string;
}

export default class AppraisalsWebPart extends BaseClientSideWebPart<IAppraisalsWebPartProps> {
	static RootUrl: string;
    static SPBuilder: SPBuilder;
    static SPHttpClient: SPHttpClient;
    private reactRoot: ReactDomRoot | undefined;

    public render(): void {
        const element: React.ReactElement<IRootProps> = React.createElement(
            Root,
            {
                properties: this.properties,
            }
        );

        if (!this.reactRoot) {
            this.reactRoot = createRoot(this.domElement);
        }
        this.reactRoot.render(element);
    }

    protected async onInit(): Promise<void> {
        await super.onInit();

		AppraisalsWebPart.RootUrl = this.properties.rootSiteUrl;
        AppraisalsWebPart.SPHttpClient = this.context.spHttpClient;

        AppraisalsWebPart.SPBuilder = new SPBuilder(this.context)
            .withRPM()
            .withAdditionalTimelines([
                InjectHeaders({
                    Accept: 'application/json;odata=nometadata',
                }),
            ]);

        setupAccessControl(this.context);
    }

    protected onDispose(): void {
        if (this.reactRoot) {
            this.reactRoot.unmount();
            this.reactRoot = undefined;
        }
    }

    protected get dataVersion(): Version {
        return Version.parse('1.0');
    }

    protected getPropertyPaneConfiguration(): IPropertyPaneConfiguration {
        return {
            pages: [
                {
                    header: {
                        description: strings.PropertyPaneDescription,
                    },
                    groups: [
                        {
                            groupName: strings.GeneralGroupName,
                            groupFields: [
								PropertyPaneTextField('rootSiteUrl', {
									label: 'Root site url',
									description: '',
								}),
                                PropertyPaneCheckbox('showOnlyLastPeriod', {
                                    checked:
                                        this.properties.showOnlyLastPeriod ||
                                        false,
                                    text: strings.ShowOnlyLastPeriodDetailsLabel,
                                }),
                            ],
                        },
                        {
                            groupName: strings.BasicGroupName,
                            groupFields: [
                                AccessControl('permissions', {
                                    key: 'test',
                                    permissions: [
                                        'create',
                                        'lock',
                                        'finish',
                                        'manage-folders',
                                        'see-other-users',
                                    ],
                                    context: this.context,
                                    selectedUserGroups:
                                        this.properties.permissions,
                                }),
                            ],
                        },
                        {
                            groupName: strings.FolderManagementGroupName,
                            groupFields: [
                                PropertyPaneTextField('defaultFolderRole', {
                                    label: strings.DefaultFolderRoleLabel,
                                    description:
                                        strings.DefaultFolderRoleDescription,
                                }),
                                PropertyPaneTextField('defaultSupportEmails', {
                                    label: strings.SupportEmailsLabel,
                                    description:
                                        strings.SupportEmailsDescription,
                                }),
                                PropertyPaneTextField('defaultGroup', {
                                    label: strings.DefaultGroupLabel,
                                    description:
                                        strings.DefaultGroupDescription,
                                }),
                            ],
                        },
                    ],
                },
            ],
        };
    }
}
