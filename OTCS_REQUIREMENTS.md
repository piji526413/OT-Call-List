OTCS — Consolidated Staging Website Corrections
Implement the following approved corrections for the Local 100 Work Equipment Overtime Call System (OTCS).

This is an implementation request, not a design discussion. Reconcile these instructions with all previously approved requirements and mockups from December 13, 2026.
1. Development Restrictions
- Work exclusively in development and staging.
- Preserve all existing working functionality.
- Use synthetic employees only.
- Do not modify production data or settings.
- Do not merge into main.
- Do not import actual employee information.
- Do not reset or rotate the owner's current staging administrator PIN.
- Do not launch production without explicit owner approval.
- Save these consolidated requirements as OTCS_REQUIREMENTS.md in the development repository for future reference.
2. Website-Wide Design Standards
Branding
- Preserve the Local 100 green-and-white theme.
- Preserve the TWU Local 100 logo.
- Preserve the full website name.
- Retain the yellow staging banner in staging only.
- Do not restore the old blue-and-white MTA theme.
Typography and alignment
- All titles, headings and button labels must use Title Case, not ALL CAPITAL LETTERS.
- Preserve acronyms such as OT, CI, CTA, PIN and T/C.
- Center page titles.
- Center all table column headings and contents, including employee names.
- Keep form labels, input contents and dropdown options left-aligned.
- Maintain consistent spacing, typography and table styling.
Department presentation
- Use consistent department headings and icons.
- CTA must use a hard-hat worker icon throughout the website.
- Maintain alternating white and light-green table rows.
Dropdowns
Apply the following styling to every dropdown:
- White background.
- Dark green text.
- Dark green selected option with white text.
- Light green hover highlight.
- Subtle green border.
- Left-aligned contents.
- Clearly distinguish department headings from employee names.
- Support desktop keyboard navigation and iPhone touch interaction.
Buttons
- Use Title Case.
- Related buttons must have equal widths and heights.
- Use appropriate icons before button text.
- Preserve explicitly approved button colors.
- Disabled buttons should retain faded versions of their intended colors.
- Use green input focus indicators.
Confirmation windows
- Replace native browser confirmation popups with custom green-and-white dialogs.
- Clearly identify the operation and affected employee or department.
- Display appropriate warnings.
- Use meaningful button labels instead of generic OK.
- Use equal-sized buttons.
- Destructive confirmation buttons must be red.
- Cancellation must not modify any records.
- Preserve all existing security and backend validation.
3. Overtime Call List
- Page title: Overtime Call List.
- Remove “Sign in through Administration to manage calls.”
- Remove unnecessary “Showing results for” date messaging.
- Keep the current New York date.
- Remove the Choose Departments dropdown completely.
- Maintain separate Car Inspectors, Painters and CTA sections.
- CTA must remain at the bottom.
- Center all table headings and contents.
- Align corresponding columns across department tables.
Buttons:
- Call: Green.
- When eligible, enable Call and show “OT Call: Not Started · Ready to start a call.” Authenticated stewards start immediately. Otherwise open the existing PIN dialog and start once after successful validation. Incorrect PIN, dismissal and unrelated logins never start a call. Active calls allow authorized cancellation and nonempty completion. Completed calls lock all controls for that New York date.
- Cancel: Red.
- Complete Call: Blue.
- Equal dimensions and consistent spacing.
Regular OT rules
- Only one regular OT opportunity exists per New York calendar day.
- The shop steward can select actions directly for employees in any department.
- No department selection dropdown is required.
- Each employee can receive only one offer per day.
- P = Pay, adds 8 hours.
- S = Save, adds 8 hours.
- C = Charge, adds 8 hours.
- N/C = No Charge, adds zero hours.
- Employees without selected actions remain completely unchanged.
- Do not automatically assign N/C to unselected employees.
- Once the daily call is completed, no second regular OT call can start that day.
- Completed calls cannot be canceled.
- Canceled calls must not apply pending adjustments or consume the daily opportunity.
- Rank employees by accumulated OT hours, with seniority as the tie-breaker.
- Do not rearrange rankings during an active call. Update rankings after completion.
- CTA does not participate in accumulated OT-hour ranking.
- Preserve existing administrator authentication requirements.
Tour Change
- Maintain a separate T/C column.
- Use interactive toggle switches during an active authorized call.
- Default to OFF.
- After completion, display a green dot for employees with Tour Change selected.
- Apply consistently to CI, Painters and CTA.
4. OT History
Use the original MTA-themed mockup as a table structure reference only. Preserve the current green-and-white Local 100 theme.
- Page title: OT History.
- Remove the Department column.
- Create three separate tables: Car Inspectors, Painters and CTA.
- Arrange employees in seniority order.
- Display the five most recent completed regular OT days, newest first.
- Do not use five consecutive calendar days unless those are actual completed OT days.
- Do not fabricate historical records.
CI and Painter table structure:

Seniority | Name | Current OT Hours | Date 1 | Date 2 | Date 3 | Date 4 | Date 5

Each completed date groups Hours and Action. CTA has Action only. Color employee actions only. Record exact balances for all active CI and Painters at completion, including unselected staff. Show a dash for missing snapshots.

Historical Hours must show the accumulated OT-hour snapshot for that date.

Historical Action:
- P: Green.
- S: Blue.
- C: Red.
- N/C: Blank.
- No selected action: Blank.
Carry forward accumulated hours appropriately when employees receive no additional hours.

Additional requirements:
- Center all headings and contents.
- Name column heading must be “Name,” without an asterisk.
- Append an asterisk to qualified employees' names only.
- Footer legend: * = Prep-booth qualified.
- Footer legend: P = Pay, S = Save, C = Charge.
- CTA must not display accumulated OT hours or ranking.
- Use the applicable approved CTA historical action structure.
- CTA icon must be a hard-hat worker.
- Ensure the five-date table remains usable on iPhone.
5. Holiday Overtime List
- Page title: Holiday Overtime List.
- Preserve green-and-white styling.
- Organize employees by department.
- Remove the Department column when separate department tables are used.
- Use Name instead of Employee.
- Center table headings and contents.
- Center the holiday name and holiday date.
- Display holiday date in MM/DD/YY format.
- Display Pending or Final instead of Draft or Committed.
- Pending status: Amber.
- Final status: Green.
- Display latest update time.
- P: Green.
- S: Blue.
- Not working: Dash.
- Place action legend below the tables.
- Remove Reload List button.
- Automatically retrieve current information when the page opens and after updates.
Steward management
Provide a visible Edit Holiday OT or equivalent management button directly on this page.

The steward must be able to:
- Authenticate using the existing administrator PIN.
- Select a designated holiday.
- Select P or S for participating employees.
- Leave employees who are not working unselected.
- Save and publish the list as Pending. Show Publishing… while saving, green confirmation and New York timestamp only on success. Disable repeat publication until edited. Preserve choices and enable retry after failure.
- Finalize the list.
- Edit a finalized list with a valid administrator session.
- Return an edited list to Pending until finalized again.
Do not require navigation to Administration or create a separate authentication system.
Holiday rules
Reconcile the following 11-holiday list with the owner's previously approved corporate holiday requirements:
1. New Year's Day
2. Martin Luther King Jr. Day
3. Presidents' Day
4. Memorial Day
5. Juneteenth
6. Independence Day
7. Labor Day
8. Veterans Day
9. Thanksgiving Day
10. Black Friday
11. Christmas Day
Exclude Columbus Day, Employee Birthday and Personal Day, subject to verification against previously approved requirements.
- Support applicable observed holiday dates.
- All employees are eligible.
- Holiday OT never affects regular accumulated OT hours.
- Retain only one current holiday list.
- No permanent Holiday OT history.
- Do not automatically remove the list at midnight.
- Retain the current list until replaced or withdrawn through the approved workflow.
6. OT Job Assignment
- Page title: OT Job Assignment.
- Display the current New York date centered below the title.
- Provide a larger, full-width message area.
- Use larger, darker and readable assignment text.
- Support multiline text, automatic wrapping and expandable height.
- Display a compact green Published status.
- Use a concise update timestamp.
- Provide a visible steward sign-in or management button directly on this page.
The steward must be able to:
- Authenticate using existing administrator authentication.
- Write free-form assignment text.
- Publish the message.
- Edit or overwrite the message.
- Clear the message.
Everyone can view published assignments without authentication.
- Preserve line breaks.
- Do not introduce employee selection or structured assignment forms.
- Automatically hide the assignment at midnight New York time.
- Display an appropriate empty-state message when no assignment exists.
- No permanent assignment history.
7. Administrator Login
- Page title: Administration.
- Form title: Administrator Login.
- Replace “Enter 4-digit PIN” with “Enter PIN.”
- PIN must contain at least four digits, not exactly four.
- Mask PIN input.
- Login button: Green.
- Cancel button: Red.
- Equal button dimensions.
- Center the PIN field. Use an accessible label without a visible duplicate. Clear Invalid PIN on input.
- Remove redundant instructional text.
- Preserve the lock icon and authorized-shop-stewards notice.
- Preserve existing login, validation, session expiration, logout and lockout protections.
8. Administration Dashboard
- Page title: Administration.
- Preserve four management cards:
  - Manage Employees.
  - Adjust OT Hours.
  - New Job Pick.
  - Change Admin PIN.
- Use dark green management icons.
- Preserve existing descriptions and layout.
- Preserve administrator authenticated status.
- Use “Log Out” instead of “Logout.”
- Log Out button: Red.
9. Manage Employees
- Use Title Case headings.
- Maintain three separate department tables.
- Use consistent department icons, including CTA hard-hat worker.
- Center all table headings and contents.
- Use consistent green table headers and alternating row colors.
- Make Add Employee button prominent, with a plus icon.
- Prep Booth indicators: Green Yes and gray No.
Employee action buttons:
- Edit: Blue with pen icon.
- Remove: Red with garbage-bin icon.
- Identical width and height.
- Consistent rounded corners and spacing.
- Center both buttons within the Action column.
Preserve existing employee management functionality.
10. Edit Employee
- Use Title Case.
- Keep form labels and input contents left-aligned.
- Employee name and seniority remain editable.
- Department remains read-only.
- Prep-booth Qualified applies only to Car Inspectors.
- Save Changes button: Green.
- Cancel button: Red.
- Equal button dimensions.
- Preserve existing backend validation.
11. Remove Employee Confirmation
Replace native browser popup with a custom confirmation window.

Title: Remove Employee.

Clearly identify the selected employee and explain that the employee will be removed from the active employee list.

Buttons:
- Cancel: Gray with X icon.
- Remove: Red with garbage-bin icon.
- Equal dimensions.
Preserve all existing employee removal restrictions and historical-data protections.
12. Add Employee
- Use Title Case.
- Keep form contents left-aligned.
- Preserve Employee Name, Seniority Number and Department fields.
- Apply approved green-and-white dropdown styling.
- Department options: Car Inspector, Painter and CTA.
- Prep-booth Qualified defaults to No.
- Hide Prep-booth Qualified when Painter or CTA is selected.
- Add Employee button: Green with plus icon.
- Cancel button: Red with X icon.
- Equal button dimensions.
- Disable Add Employee until required information is valid.
Preserve:
- Seniority uniqueness within each department.
- Reuse of inactive seniority numbers.
- Zero starting accumulated OT hours where applicable.
- Existing backend validation.
13. Adjust OT Hours
- Use Title Case.
- Keep form contents left-aligned.
- Apply approved dropdown styling.
- Group employees by Car Inspectors and Painters.
- Exclude CTA.
- Preserve Current OT Hours, Adjustment Hours and New OT Hours fields.
- Current and New OT Hours remain read-only.
- Automatically calculate New OT Hours.
- Prevent negative resulting balances.
- Adjust Hours button: Green.
- Cancel button: Red.
- Equal button dimensions.
- Enable adjustment submission only for valid inputs.
Adjustment History
- Preserve Adjustment History.
- Use consistent green table headers.
- Center all headings and contents.
- Preserve pagination.
- Previous and Next buttons: Green when enabled, faded green when disabled.
Confirmation dialog
Title: Confirm OT Hours Adjustment.

Display:
- Employee name.
- Current OT Hours.
- Adjustment amount, including positive or negative sign.
- New OT Hours.
Buttons:
- Confirm: Green with checkmark.
- Cancel: Red with X.
- Equal dimensions.
A valid administrator session is sufficient. Do not require a fresh PIN for each adjustment.
14. New Job Pick
- Use Title Case.
- Apply approved department dropdown styling.
- Include Car Inspectors and Painters only.
- Exclude CTA.
- Replace “Enter 4-digit PIN” with “Enter PIN.”
- Preserve yellow warning box.
- Reset OT Hours button: Red, faded red when disabled.
- Cancel button: Gray.
- Equal button dimensions.
Confirmation dialog
Title: Confirm New Job Pick.

Display the selected department and explain:
- Accumulated OT hours for the selected department will reset to zero.
- Adjustment history for the selected department will be permanently deleted.
- Other departments and previous OT History records remain unaffected.
Buttons:
- Confirm Reset: Red with warning icon.
- Cancel: Gray with X icon.
- Equal dimensions.
Preserve:
- Fresh administrator PIN verification.
- Department isolation.
- Mandatory confirmation.
- Active OT call protection.
- Existing database reset logic.
15. Change Admin PIN
- Use Title Case.
- Retain Current PIN, New PIN and Confirm New PIN.
- Placeholder: Enter new PIN (minimum 4 digits).
- Mask all PIN inputs.
- Use green input focus borders.
- Change PIN button: Green with lock icon.
- Cancel button: Red with X icon.
- Equal dimensions.
- Preserve yellow warning box.
- Replace native confirmation popup if present.
Preserve:
- Minimum four-digit PIN validation.
- Matching new PIN confirmation.
- Current PIN verification.
- Disabled submission until inputs are valid.
- Invalidation of all administrator sessions after a successful PIN change.
Do not change the owner's current staging PIN during implementation or acceptance testing.
16. Regression Testing
Before returning the staging website to the owner:
- Reconcile all previously approved requirements.
- Inspect every page, secondary form and confirmation dialog.
- Verify desktop and iPhone layouts.
- Verify consistent headings, alignment, buttons, icons and dropdown styling.
- Correct duplicate HTML IDs if present.
- Verify JavaScript syntax.
- Check browser console errors.
- Verify public read-only access.
- Verify administrator authentication.
- Verify employee management.
- Verify regular OT actions, T/C, completion and cancellation.
- Verify active-call refresh recovery.
- Verify the one-OT-opportunity-per-day restriction.
- Verify unselected employees remain unchanged.
- Verify ranking updates after completion.
- Verify five-date OT History.
- Verify historical accumulated-hour snapshots.
- Verify Holiday OT pending, final, editing and replacement workflows.
- Verify OT Job Assignment publishing, editing, clearing and midnight expiration.
- Verify OT-hour adjustment calculations and history.
- Verify New Job Pick department isolation.
- Verify PIN validation using isolated tests without changing the owner's staging PIN.
- Verify all custom confirmation and cancellation behaviors.
- Do not weaken backend security.
17. Required Final Deliverables
Complete the implementation and publish the corrected staging website.

Provide:
1. Corrected staging website URL.
2. Development branch and commit identifier.
3. List of modified files.
4. Correction-by-correction implementation report.
5. Desktop and mobile screenshots.
6. Functional regression test results.
7. Any unresolved issues, limitations or deviations.
8. Confirmation that production remains untouched.
9. Confirmation that the owner's staging administrator PIN remains unchanged.
10. Confirmation that OTCS_REQUIREMENTS.md has been saved in the development repository.
Do not report any correction as completed unless actually implemented and verified.

The owner has already reviewed the website extensively. The next review must focus on verifying implemented corrections, not repeating the design discussion.

Proceed with implementation without unnecessary interruptions. Request owner input only when an unresolved requirement, security concern or genuine blocker prevents safe progress.

Actual employee data import and production launch remain reserved for the owner's final approval.
