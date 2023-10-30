/**
 * @license Copyright (c) 2003-2023, CKSource Holding sp. z o.o. All rights reserved.
 * For licensing, see LICENSE.md or https://ckeditor.com/legal/ckeditor-oss-license
 */
import { InlineEditor as InlineEditorBase } from '@ckeditor/ckeditor5-editor-inline';
export default class InlineEditor extends InlineEditorBase {
    static builtinPlugins: any[];
    static defaultConfig: {
        autoParagraph: boolean;
        toolbar: {
            items: string[];
        };
        image: {
            toolbar: (string | {
                name: string;
                title: string;
                items: string[];
                defaultItem: string;
            })[];
        };
        table: {
            contentToolbar: string[];
        };
        math: {
            engine: string;
            outputType: string;
            className: string;
        };
        language: string;
    };
}
