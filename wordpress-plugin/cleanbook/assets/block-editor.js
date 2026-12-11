/* Block editor UI for the CleanBook block. Plain JS, no build step needed. */
(function (wp) {
  var el = wp.element.createElement;
  var __ = wp.i18n.__;
  var useBlockProps = wp.blockEditor.useBlockProps;
  var InspectorControls = wp.blockEditor.InspectorControls;
  var PanelBody = wp.components.PanelBody;
  var TextControl = wp.components.TextControl;
  var Placeholder = wp.components.Placeholder;

  wp.blocks.registerBlockType('cleanbook/booking-form', {
    edit: function (props) {
      return el('div', useBlockProps(),
        el(InspectorControls, null,
          el(PanelBody, { title: __('Booking form', 'cleanbook') },
            el(TextControl, {
              label: __('Company key (optional)', 'cleanbook'),
              help: __('Leave empty to use the key from Settings > CleanBook.', 'cleanbook'),
              value: props.attributes.company,
              onChange: function (v) { props.setAttributes({ company: v }); }
            })
          )
        ),
        el(Placeholder, {
          icon: 'calendar-alt',
          label: __('CleanBook booking form', 'cleanbook'),
          instructions: __('The instant-price booking form shows here on the live page.', 'cleanbook')
        })
      );
    },
    save: function () { return null; }
  });
})(window.wp);
