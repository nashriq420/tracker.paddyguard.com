import React, { useState } from 'react';
import { BookOpen, Users, MapPin, BarChart3, Upload, Settings, ChevronRight, Home, Menu, X } from 'lucide-react';

const PaddyGuardDocs = () => {
  const [activeSection, setActiveSection] = useState('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const sections = {
    overview: {
      title: 'System Overview',
      icon: Home,
      content: (
        <div className="space-y-6">
          <h2 className="text-3xl font-bold text-gray-900">Paddy Guard System Overview</h2>
          
          <div className="bg-green-50 border-l-4 border-green-500 p-6 rounded-r-lg">
            <h3 className="text-xl font-semibold text-green-900 mb-2">About Paddy Guard</h3>
            <p className="text-gray-700">
              Paddy Guard is a comprehensive Growth Enhancer & Disease Prevention Tracker designed for 
              paddy rice cultivation management. The system enables efficient tracking of plots, yields, 
              farmers, and photos with GPS location data across multiple regions in Malaysia.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            <div className="bg-blue-50 p-6 rounded-lg">
              <Users className="w-12 h-12 text-blue-600 mb-4" />
              <h4 className="font-semibold text-gray-900 mb-2">3 User Roles</h4>
              <ul className="text-sm text-gray-700 space-y-1">
                <li>• Administrator</li>
                <li>• Region Manager</li>
                <li>• Farmer</li>
              </ul>
            </div>

            <div className="bg-purple-50 p-6 rounded-lg">
              <MapPin className="w-12 h-12 text-purple-600 mb-4" />
              <h4 className="font-semibold text-gray-900 mb-2">4-Tier Location System</h4>
              <ul className="text-sm text-gray-700 space-y-1">
                <li>• State</li>
                <li>• Region (Authority)</li>
                <li>• Cooperation (PPK)</li>
                <li>• Location</li>
              </ul>
            </div>

            <div className="bg-orange-50 p-6 rounded-lg">
              <BarChart3 className="w-12 h-12 text-orange-600 mb-4" />
              <h4 className="font-semibold text-gray-900 mb-2">Key Features</h4>
              <ul className="text-sm text-gray-700 space-y-1">
                <li>• Yield tracking (2 seasons)</li>
                <li>• Photo upload with GPS</li>
                <li>• Analytics & reports</li>
              </ul>
            </div>
          </div>

          <div className="bg-gray-50 p-6 rounded-lg">
            <h3 className="text-xl font-semibold text-gray-900 mb-4">Default Login Credentials</h3>
            <div className="bg-white p-4 rounded border-2 border-gray-200">
              <p className="font-mono text-sm">
                <strong>Phone:</strong> 0123456789<br />
                <strong>Password:</strong> admin123
              </p>
            </div>
          </div>
        </div>
      )
    },
    admin: {
      title: 'Administrator Guide',
      icon: Settings,
      content: (
        <div className="space-y-8">
          <h2 className="text-3xl font-bold text-gray-900">Administrator Documentation</h2>
          
          <section className="bg-white p-6 rounded-lg shadow-sm border">
            <h3 className="text-2xl font-semibold text-blue-600 mb-4">Dashboard Overview</h3>
            <p className="text-gray-700 mb-4">
              The admin dashboard provides complete system oversight with four key statistics cards:
            </p>
            <ul className="space-y-2 text-gray-700">
              <li className="flex items-start">
                <span className="bg-blue-100 text-blue-800 px-2 py-1 rounded mr-3 text-sm font-semibold">Total Users</span>
                <span>All users across the system</span>
              </li>
              <li className="flex items-start">
                <span className="bg-green-100 text-green-800 px-2 py-1 rounded mr-3 text-sm font-semibold">Total Plots</span>
                <span>All plots in the system</span>
              </li>
              <li className="flex items-start">
                <span className="bg-purple-100 text-purple-800 px-2 py-1 rounded mr-3 text-sm font-semibold">Region Managers</span>
                <span>Count of region manager users</span>
              </li>
              <li className="flex items-start">
                <span className="bg-orange-100 text-orange-800 px-2 py-1 rounded mr-3 text-sm font-semibold">Farmers</span>
                <span>Count of farmer users</span>
              </li>
            </ul>
          </section>

          <section className="bg-white p-6 rounded-lg shadow-sm border">
            <h3 className="text-2xl font-semibold text-blue-600 mb-4">📊 Analytics Dashboard</h3>
            
            <div className="space-y-6">
              <div>
                <h4 className="font-semibold text-gray-900 mb-2">Yield Trends Chart</h4>
                <p className="text-gray-700 mb-2">Line chart showing average yield by region across two seasons.</p>
                <ul className="text-sm text-gray-600 ml-4 space-y-1">
                  <li>• Compare Season 1 vs Season 2 performance</li>
                  <li>• Filter by year (2024, 2025, 2026)</li>
                  <li>• Identify regional performance patterns</li>
                </ul>
              </div>

              <div>
                <h4 className="font-semibold text-gray-900 mb-2">Region Performance Chart</h4>
                <p className="text-gray-700 mb-2">Bar chart showing average total yield by region.</p>
                <ul className="text-sm text-gray-600 ml-4 space-y-1">
                  <li>• Visual comparison of regional productivity</li>
                  <li>• Color-coded by region</li>
                </ul>
              </div>

              <div>
                <h4 className="font-semibold text-gray-900 mb-2">Improvement Rate Chart</h4>
                <p className="text-gray-700 mb-2">Bar chart showing percentage improvement from Season 1 to Season 2.</p>
                <ul className="text-sm text-gray-600 ml-4 space-y-1">
                  <li>• Green bars: positive improvement</li>
                  <li>• Red bars: negative change</li>
                </ul>
              </div>

              <div>
                <h4 className="font-semibold text-gray-900 mb-2">🏆 Top 10 Performing Plots</h4>
                <p className="text-gray-700 mb-2">Table showing highest improvement plots with medal indicators.</p>
                <ul className="text-sm text-gray-600 ml-4 space-y-1">
                  <li>• Rank, Plot Lot, Farmer, Region, Location</li>
                  <li>• Season 1 & 2 yields with improvement percentage</li>
                  <li>• Medals for top 3 performers</li>
                </ul>
              </div>
            </div>
          </section>

          <section className="bg-white p-6 rounded-lg shadow-sm border">
            <h3 className="text-2xl font-semibold text-blue-600 mb-4">📍 Location Hierarchy Management</h3>
            
            <div className="space-y-4">
              <div className="bg-gray-50 p-4 rounded">
                <h4 className="font-semibold text-gray-900 mb-2">4-Tier Structure</h4>
                <div className="ml-4 space-y-2">
                  <div className="flex items-center space-x-2">
                    <span className="bg-blue-500 text-white px-3 py-1 rounded">1</span>
                    <span className="font-semibold">State</span>
                    <span className="text-sm text-gray-600">(e.g., Selangor, Kedah)</span>
                  </div>
                  <div className="flex items-center space-x-2 ml-6">
                    <span className="bg-green-500 text-white px-3 py-1 rounded">2</span>
                    <span className="font-semibold">Region (Authority)</span>
                    <span className="text-sm text-gray-600">(e.g., IADA Barat Laut, MADA)</span>
                  </div>
                  <div className="flex items-center space-x-2 ml-12">
                    <span className="bg-yellow-500 text-white px-3 py-1 rounded">3</span>
                    <span className="font-semibold">Cooperation (PPK)</span>
                    <span className="text-sm text-gray-600">(e.g., PPK Sungai Besar)</span>
                  </div>
                  <div className="flex items-center space-x-2 ml-18">
                    <span className="bg-purple-500 text-white px-3 py-1 rounded">4</span>
                    <span className="font-semibold">Location</span>
                    <span className="text-sm text-gray-600">(e.g., Sungai Dorami 9)</span>
                  </div>
                </div>
              </div>

              <div>
                <h4 className="font-semibold text-gray-900 mb-3">Adding Locations</h4>
                <div className="space-y-3">
                  <div className="border-l-4 border-blue-500 pl-4">
                    <p className="font-semibold">Add State</p>
                    <ol className="text-sm text-gray-600 mt-1 space-y-1">
                      <li>1. Click "+ State" button</li>
                      <li>2. Enter State Code (e.g., "SEL")</li>
                      <li>3. Enter State Name (e.g., "Selangor")</li>
                      <li>4. Click "Add State"</li>
                    </ol>
                  </div>

                  <div className="border-l-4 border-green-500 pl-4">
                    <p className="font-semibold">Add Region</p>
                    <ol className="text-sm text-gray-600 mt-1 space-y-1">
                      <li>1. Click "+ Region" button</li>
                      <li>2. Select State</li>
                      <li>3. Enter Region Code (e.g., "SB")</li>
                      <li>4. Enter Region Name and Authority</li>
                      <li>5. Click "Add Region"</li>
                    </ol>
                  </div>

                  <div className="border-l-4 border-yellow-500 pl-4">
                    <p className="font-semibold">Add Cooperation (PPK)</p>
                    <ol className="text-sm text-gray-600 mt-1 space-y-1">
                      <li>1. Click "+ Cooperation" button</li>
                      <li>2. Select State and Region</li>
                      <li>3. Enter Cooperation Code and Name</li>
                      <li>4. Click "Add Cooperation"</li>
                    </ol>
                  </div>

                  <div className="border-l-4 border-purple-500 pl-4">
                    <p className="font-semibold">Add Location</p>
                    <ol className="text-sm text-gray-600 mt-1 space-y-1">
                      <li>1. Click "+ Location" button</li>
                      <li>2. Select State, Region, and Cooperation</li>
                      <li>3. Enter Location Name</li>
                      <li>4. Click "Add Location"</li>
                    </ol>
                  </div>
                </div>
              </div>

              <div>
                <h4 className="font-semibold text-gray-900 mb-2">Editing & Deleting</h4>
                <ul className="text-sm text-gray-600 ml-4 space-y-1">
                  <li>• Click "Edit" button next to any location item</li>
                  <li>• Modify the details in the modal</li>
                  <li>• Click "Update" to save or "Delete" to remove</li>
                  <li>• ⚠️ Deleting affects all child locations (soft delete)</li>
                </ul>
              </div>
            </div>
          </section>

          <section className="bg-white p-6 rounded-lg shadow-sm border">
            <h3 className="text-2xl font-semibold text-blue-600 mb-4">👥 User Management</h3>
            
            <div className="space-y-4">
              <div>
                <h4 className="font-semibold text-gray-900 mb-2">Adding a User</h4>
                <ol className="space-y-2 text-gray-700">
                  <li className="flex items-start">
                    <span className="bg-blue-500 text-white rounded-full w-6 h-6 flex items-center justify-center mr-3 mt-0.5">1</span>
                    <span>Click "+ Add User" button in User Management section</span>
                  </li>
                  <li className="flex items-start">
                    <span className="bg-blue-500 text-white rounded-full w-6 h-6 flex items-center justify-center mr-3 mt-0.5">2</span>
                    <div>
                      <span className="block mb-1">Fill in the required fields:</span>
                      <ul className="ml-4 text-sm space-y-1">
                        <li>• Name</li>
                        <li>• Phone Number (unique)</li>
                        <li>• Password</li>
                        <li>• Role (Admin, Region Manager, or Farmer)</li>
                      </ul>
                    </div>
                  </li>
                  <li className="flex items-start">
                    <span className="bg-blue-500 text-white rounded-full w-6 h-6 flex items-center justify-center mr-3 mt-0.5">3</span>
                    <div>
                      <span className="block mb-1">If role is Region Manager or Farmer:</span>
                      <ul className="ml-4 text-sm space-y-1">
                        <li>• Select State</li>
                        <li>• Select Region (filtered by state)</li>
                        <li>• Select Cooperation (filtered by region)</li>
                        <li>• Select Location (filtered by cooperation)</li>
                      </ul>
                    </div>
                  </li>
                  <li className="flex items-start">
                    <span className="bg-blue-500 text-white rounded-full w-6 h-6 flex items-center justify-center mr-3 mt-0.5">4</span>
                    <span>Click "Create User"</span>
                  </li>
                </ol>
              </div>

              <div>
                <h4 className="font-semibold text-gray-900 mb-2">Editing a User</h4>
                <ol className="space-y-1 text-gray-700 text-sm">
                  <li>1. Click "Edit" button next to user in the table</li>
                  <li>2. Modify user details (name, phone, role, location)</li>
                  <li>3. Optionally change password (leave blank to keep current)</li>
                  <li>4. Click "Update User"</li>
                </ol>
              </div>

              <div>
                <h4 className="font-semibold text-gray-900 mb-2">Deleting a User</h4>
                <ol className="space-y-1 text-gray-700 text-sm">
                  <li>1. Click "Edit" on the user</li>
                  <li>2. Click "Delete User" button</li>
                  <li>3. Confirm deletion</li>
                  <li>⚠️ This will delete all user's plots and associated data</li>
                </ol>
              </div>

              <div>
                <h4 className="font-semibold text-gray-900 mb-2">Searching & Filtering</h4>
                <ul className="text-sm text-gray-600 ml-4 space-y-1">
                  <li>• Use search bar to find by name or phone</li>
                  <li>• Filter by role: All Roles, Admin, Region Manager, Farmer</li>
                </ul>
              </div>
            </div>
          </section>

          <section className="bg-white p-6 rounded-lg shadow-sm border">
            <h3 className="text-2xl font-semibold text-blue-600 mb-4">🌾 Plot Management</h3>
            
            <div className="space-y-4">
              <div>
                <h4 className="font-semibold text-gray-900 mb-2">Adding a Plot</h4>
                <ol className="space-y-1 text-gray-700 text-sm">
                  <li>1. Click "+ Add Plot" button</li>
                  <li>2. Enter Plot Lot Number (unique identifier)</li>
                  <li>3. Select Farmer from dropdown</li>
                  <li>4. Select State → Region → Cooperation → Location</li>
                  <li>5. Click "Create Plot"</li>
                </ol>
              </div>

              <div>
                <h4 className="font-semibold text-gray-900 mb-2">Updating Yield Data</h4>
                <ol className="space-y-1 text-gray-700 text-sm">
                  <li>1. In the plots table, click Season 1 or Season 2 button</li>
                  <li>2. Enter yield in kilograms</li>
                  <li>3. Optionally add notes</li>
                  <li>4. Click "Save Yield"</li>
                  <li>• System automatically calculates improvement percentage</li>
                </ol>
              </div>

              <div>
                <h4 className="font-semibold text-gray-900 mb-2">Filtering Plots</h4>
                <ul className="text-sm text-gray-600 ml-4 space-y-1">
                  <li>• Search by plot lot or farmer name</li>
                  <li>• Filter by Year (2024, 2025, 2026)</li>
                  <li>• Filter by Region</li>
                </ul>
              </div>

              <div>
                <h4 className="font-semibold text-gray-900 mb-2">Deleting a Plot</h4>
                <ol className="space-y-1 text-gray-700 text-sm">
                  <li>1. Click "Delete" button on plot row</li>
                  <li>2. Confirm deletion</li>
                  <li>⚠️ This will delete all yield records and photos for this plot</li>
                </ol>
              </div>
            </div>
          </section>

          <section className="bg-white p-6 rounded-lg shadow-sm border">
            <h3 className="text-2xl font-semibold text-blue-600 mb-4">⚡ Bulk Operations</h3>
            
            <div className="space-y-6">
              <div className="border-l-4 border-green-500 pl-4">
                <h4 className="font-semibold text-gray-900 mb-2">📥 Import Farmers from Excel</h4>
                <ol className="space-y-1 text-sm text-gray-700">
                  <li>1. Click "Download Template" to get the Excel format</li>
                  <li>2. Fill in farmer data: Name, Phone, Password, Region, Location</li>
                  <li>3. Click "Choose File" and select your Excel file (.xlsx, .xls, .csv)</li>
                  <li>4. System will process and show progress</li>
                  <li>5. Review success/failure summary</li>
                </ol>
                <p className="text-xs text-gray-500 mt-2">Template columns: Name, Phone, Password, Region, Location</p>
              </div>

              <div className="border-l-4 border-blue-500 pl-4">
                <h4 className="font-semibold text-gray-900 mb-2">📊 Import Yield Data</h4>
                <ol className="space-y-1 text-sm text-gray-700">
                  <li>1. Click "Download Template" for CSV format</li>
                  <li>2. Fill in: Plot Lot, Year, Season, Yield KG, Notes</li>
                  <li>3. Click "Choose File" and select CSV</li>
                  <li>4. System matches plot lots and imports yields</li>
                </ol>
                <p className="text-xs text-gray-500 mt-2">Template columns: Plot Lot, Year, Season, Yield KG, Notes</p>
              </div>

              <div className="border-l-4 border-purple-500 pl-4">
                <h4 className="font-semibold text-gray-900 mb-2">📸 Bulk Photo Upload</h4>
                <ol className="space-y-1 text-sm text-gray-700">
                  <li>1. Select a plot from dropdown</li>
                  <li>2. Click "Choose Photos" (max 10 photos)</li>
                  <li>3. System uploads all photos with GPS extraction</li>
                  <li>4. View progress bar and completion summary</li>
                </ol>
                <p className="text-xs text-gray-500 mt-2">Supported formats: JPG, PNG, GIF (max 10MB each)</p>
              </div>
            </div>
          </section>

          <section className="bg-white p-6 rounded-lg shadow-sm border">
            <h3 className="text-2xl font-semibold text-blue-600 mb-4">📷 Photo Management</h3>
            
            <div className="space-y-4">
              <div>
                <h4 className="font-semibold text-gray-900 mb-2">Viewing Photos by Region</h4>
                <ul className="text-sm text-gray-600 ml-4 space-y-1">
                  <li>• Filter by Region and Location</li>
                  <li>• Photos grouped by region → location</li>
                  <li>• Shows plot lot, farmer name, date/time, GPS coordinates</li>
                  <li>• Click photo to view full size</li>
                </ul>
              </div>

              <div>
                <h4 className="font-semibold text-gray-900 mb-2">🗺️ Photo Location Map</h4>
                <ol className="space-y-1 text-sm text-gray-700">
                  <li>1. Click "Show Map" button</li>
                  <li>2. Interactive map displays all photos with GPS data</li>
                  <li>3. Markers show number of photos at each location</li>
                  <li>4. Color-coded by region (Blue: IADA Barat Laut, Green: MADA)</li>
                  <li>5. Click marker to see plot details and view photos</li>
                </ol>
                
                <div className="bg-gray-50 p-3 rounded mt-3">
                  <p className="font-semibold text-sm mb-2">Map Statistics:</p>
                  <ul className="text-xs text-gray-600 space-y-1">
                    <li>• Photos with GPS: Count of geotagged photos</li>
                    <li>• Photos without GPS: Count missing location data</li>
                    <li>• Total Plots Mapped: Unique plots with GPS photos</li>
                  </ul>
                </div>
              </div>
            </div>
          </section>
        </div>
      )
    },
    regionManager: {
      title: 'Region Manager Guide',
      icon: Users,
      content: (
        <div className="space-y-8">
          <h2 className="text-3xl font-bold text-gray-900">Region Manager Documentation</h2>
          
          <section className="bg-white p-6 rounded-lg shadow-sm border">
            <h3 className="text-2xl font-semibold text-purple-600 mb-4">Dashboard Overview</h3>
            <p className="text-gray-700 mb-4">
              Region managers oversee farmers and plots within their assigned authority area.
            </p>
            <ul className="space-y-2 text-gray-700">
              <li className="flex items-start">
                <span className="bg-green-100 text-green-800 px-2 py-1 rounded mr-3 text-sm font-semibold">My Farmers</span>
                <span>Total farmers in your region</span>
              </li>
              <li className="flex items-start">
                <span className="bg-blue-100 text-blue-800 px-2 py-1 rounded mr-3 text-sm font-semibold">Total Plots</span>
                <span>All plots under your management</span>
              </li>
              <li className="flex items-start">
                <span className="bg-purple-100 text-purple-800 px-2 py-1 rounded mr-3 text-sm font-semibold">Completed Season 1</span>
                <span>Plots with Season 1 yield recorded</span>
              </li>
              <li className="flex items-start">
                <span className="bg-orange-100 text-orange-800 px-2 py-1 rounded mr-3 text-sm font-semibold">Avg Improvement</span>
                <span>Average yield improvement percentage</span>
              </li>
            </ul>
          </section>

          <section className="bg-white p-6 rounded-lg shadow-sm border">
            <h3 className="text-2xl font-semibold text-purple-600 mb-4">👨‍🌾 Farmer Management</h3>
            
            <div className="space-y-4">
              <div>
                <h4 className="font-semibold text-gray-900 mb-2">Adding a Farmer</h4>
                <ol className="space-y-2 text-gray-700 text-sm">
                  <li>1. Click "+ Add Farmer" button</li>
                  <li>2. Enter farmer details:
                    <ul className="ml-4 mt-1 space-y-1">
                      <li>• Name</li>
                      <li>• Phone Number</li>
                      <li>• Password</li>
                    </ul>
                  </li>
                  <li>3. Select location (limited to your region):
                    <ul className="ml-4 mt-1 space-y-1">
                      <li>• Region (automatically filtered to your authority)</li>
                      <li>• Cooperation (PPK)</li>
                      <li>• Location</li>
                    </ul>
                  </li>
                  <li>4. Click "Create Farmer"</li>
                </ol>
              </div>

              <div>
                <h4 className="font-semibold text-gray-900 mb-2">Viewing Farmer Details</h4>
                <ol className="space-y-1 text-gray-700 text-sm">
                  <li>1. Click "View" button next to farmer name</li>
                  <li>2. Modal shows:
                    <ul className="ml-4 mt-1 space-y-1">
                      <li>• Farmer profile (name, phone, region, location)</li>
                      <li>• Statistics (total plots, yields, season completion)</li>
                      <li>• List of all plots with yield data</li>
                      <li>• Plots grouped by location</li>
                      <li>• Season-to-season improvement tracking</li>
                    </ul>
                  </li>
                </ol>
              </div>

              <div>
                <h4 className="font-semibold text-gray-900 mb-2">Searching Farmers</h4>
                <ul className="text-sm text-gray-600 ml-4 space-y-1">
                  <li>• Use search bar to find by name or phone number</li>
                  <li>• View total plots assigned to each farmer</li>
                  <li>• See farmer creation date</li>
                </ul>
              </div>
            </div>
          </section>

          <section className="bg-white p-6 rounded-lg shadow-sm border">
            <h3 className="text-2xl font-semibold text-purple-600 mb-4">🌾 Plot Management</h3>
            
            <div className="space-y-4">
              <div>
                <h4 className="font-semibold text-gray-900 mb-2">Adding a Plot</h4>
                <ol className="space-y-1 text-gray-700 text-sm">
                  <li>1. Click "+ Add Plot" button</li>
                  <li>2. Enter Plot Lot Number (unique)</li>
                  <li>3. Select Farmer (from your region only)</li>
                  <li>4. Select location hierarchy (filtered to your region)</li>
                  <li>5. Click "Create Plot"</li>
                </ol>
              </div>

              <div>
                <h4 className="font-semibold text-gray-900 mb-2">Recording Yield Data</h4>
                <ol className="space-y-1 text-gray-700 text-sm">
                  <li>1. Find plot in "Plots in My Region" table</li>
                  <li>2. Click "Add" or yield value for Season 1 or Season 2</li>
                  <li>3. Enter yield in kilograms</li>
                  <li>4. Add optional notes about the harvest</li>
                  <li>5. Click "Save Yield"</li>
                  <li>• System shows improvement percentage automatically</li>
                </ol>
              </div>

              <div>
                <h4 className="font-semibold text-gray-900 mb-2">Filtering & Searching Plots</h4>
                <ul className="text-sm text-gray-600 ml-4 space-y-1">
                  <li>• Search by plot lot number or farmer name</li>
                  <li>• Filter by year (2024, 2025, 2026)</li>
                  <li>• Filter by location within your region</li>
                  <li>• View yield comparison with color-coded badges</li>
                </ul>
              </div>

              <div>
                <h4 className="font-semibold text-gray-900 mb-2">Deleting a Plot</h4>
                <ol className="space-y-1 text-gray-700 text-sm">
                  <li>1. Click "Delete" button on plot row</li>
                  <li>2. Confirm deletion</li>
                  <li>⚠️ Only plots in your region can be deleted</li>
                </ol>
              </div>
            </div>
          </section>

          <section className="bg-white p-6 rounded-lg shadow-sm border">
            <h3 className="text-2xl font-semibold text-purple-600 mb-4">📊 Performance Tracking</h3>
            
            <div className="space-y-3">
              <div className="bg-gray-50 p-4 rounded">
                <h4 className="font-semibold text-gray-900 mb-2">Yield Improvement Indicators</h4>
                <ul className="text-sm text-gray-600 space-y-2">
                  <li className="flex items-center">
                    <span className="bg-green-100 text-green-800 px-3 py-1 rounded mr-3 font-semibold">+15.5%</span>
                    <span>Green badge: Positive improvement</span>
                  </li>
                  <li className="flex items-center">
                    <span className="bg-yellow-100 text-yellow-800 px-3 py-1 rounded mr-3 font-semibold">-5.2%</span>
                    <span>Yellow badge: Decline in yield</span>
                  </li>
                </ul>
              </div>

              <div>
                <h4 className="font-semibold text-gray-900 mb-2">Monitoring Farmer Performance</h4>
                <ul className="text-sm text-gray-600 ml-4 space-y-1">
                  <li>• View farmer details to see all their plots grouped by location</li>
                  <li>• Track completion rates for both seasons</li>
                  <li>• Identify top performers and those needing support</li>
                  <li>• Monitor total yield production per farmer</li>
                </ul>
              </div>
            </div>
          </section>
        </div>
      )
    },
    farmer: {
      title: 'Farmer Guide',
      icon: Upload,
      content: (
        <div className="space-y-8">
          <h2 className="text-3xl font-bold text-gray-900">Farmer Documentation</h2>
          
          <section className="bg-white p-6 rounded-lg shadow-sm border">
            <h3 className="text-2xl font-semibold text-green-600 mb-4">Dashboard Overview</h3>
            <p className="text-gray-700 mb-4">
              Farmers can view their plots, check yield data, and upload photos with GPS location.
            </p>
            <ul className="space-y-2 text-gray-700">
              <li className="flex items-start">
                <span className="bg-green-100 text-green-800 px-2 py-1 rounded mr-3 text-sm font-semibold">My Plots</span>
                <span>Total plots assigned to you</span>
              </li>
              <li className="flex items-start">
                <span className="bg-blue-100 text-blue-800 px-2 py-1 rounded mr-3 text-sm font-semibold">Season 1 Complete</span>
                <span>Plots with Season 1 yield recorded</span>
              </li>
              <li className="flex items-start">
                <span className="bg-purple-100 text-purple-800 px-2 py-1 rounded mr-3 text-sm font-semibold">Season 2 Complete</span>
                <span>Plots with Season 2 yield recorded</span>
              </li>
              <li className="flex items-start">
                <span className="bg-orange-100 text-orange-800 px-2 py-1 rounded mr-3 text-sm font-semibold">Photos Uploaded</span>
                <span>Total photos you've uploaded</span>
              </li>
            </ul>
          </section>

          <section className="bg-white p-6 rounded-lg shadow-sm border">
            <h3 className="text-2xl font-semibold text-green-600 mb-4">🌾 Viewing Your Plots</h3>
            
            <div className="space-y-4">
              <div>
                <h4 className="font-semibold text-gray-900 mb-2">My Plots Table</h4>
                <p className="text-gray-700 text-sm mb-2">
                  The plots table shows all plots assigned to you with the following information:
                </p>
                <ul className="text-sm text-gray-600 ml-4 space-y-1">
                  <li>• <strong>Plot Lot:</strong> Unique identifier for the plot</li>
                  <li>• <strong>Location:</strong> Specific location of the plot</li>
                  <li>• <strong>Season 1 (kg):</strong> First season yield or "Not recorded"</li>
                  <li>• <strong>Season 2 (kg):</strong> Second season yield or "Not recorded"</li>
                  <li>• <strong>Change:</strong> Percentage improvement from Season 1 to Season 2</li>
                  <li>• <strong>Photos:</strong> Number of photos uploaded for this plot</li>
                </ul>
              </div>

              <div>
                <h4 className="font-semibold text-gray-900 mb-2">Filtering by Year</h4>
                <ul className="text-sm text-gray-600 ml-4 space-y-1">
                  <li>• Use year dropdown to view data from 2024, 2025, or 2026</li>
                  <li>• Yield data automatically updates based on selected year</li>
                </ul>
              </div>

              <div>
                <h4 className="font-semibold text-gray-900 mb-2">Understanding Improvement Badges</h4>
                <ul className="text-sm text-gray-600 space-y-2">
                  <li className="flex items-center">
                    <span className="bg-green-100 text-green-800 px-3 py-1 rounded mr-3 font-semibold text-sm">+12.5%</span>
                    <span>Green: Your yield improved! Great job!</span>
                  </li>
                  <li className="flex items-center">
                    <span className="bg-yellow-100 text-yellow-800 px-3 py-1 rounded mr-3 font-semibold text-sm">-3.2%</span>
                    <span>Yellow: Yield decreased - consult with region manager</span>
                  </li>
                </ul>
              </div>
            </div>
          </section>

          <section className="bg-white p-6 rounded-lg shadow-sm border">
            <h3 className="text-2xl font-semibold text-green-600 mb-4">📸 Uploading Plot Photos</h3>
            
            <div className="space-y-4">
              <div className="bg-blue-50 border-l-4 border-blue-500 p-4">
                <p className="font-semibold text-blue-900 mb-1">📍 GPS Auto-Detection</p>
                <p className="text-sm text-blue-800">
                  Photos taken with your smartphone will automatically include GPS coordinates 
                  showing the exact location of your plot!
                </p>
              </div>

              <div>
                <h4 className="font-semibold text-gray-900 mb-2">How to Upload Photos</h4>
                <ol className="space-y-2 text-gray-700 text-sm">
                  <li className="flex items-start">
                    <span className="bg-green-500 text-white rounded-full w-6 h-6 flex items-center justify-center mr-3 mt-0.5 flex-shrink-0">1</span>
                    <span>Select the plot from the dropdown menu</span>
                  </li>
                  <li className="flex items-start">
                    <span className="bg-green-500 text-white rounded-full w-6 h-6 flex items-center justify-center mr-3 mt-0.5 flex-shrink-0">2</span>
                    <div>
                      <span className="block mb-1">Choose your photo upload method:</span>
                      <ul className="ml-4 space-y-1">
                        <li>• <strong>Click</strong> the upload area to browse files</li>
                        <li>• <strong>Drag and drop</strong> a photo onto the upload area</li>
                      </ul>
                    </div>
                  </li>
                  <li className="flex items-start">
                    <span className="bg-green-500 text-white rounded-full w-6 h-6 flex items-center justify-center mr-3 mt-0.5 flex-shrink-0">3</span>
                    <span>Wait for the upload to complete</span>
                  </li>
                  <li className="flex items-start">
                    <span className="bg-green-500 text-white rounded-full w-6 h-6 flex items-center justify-center mr-3 mt-0.5 flex-shrink-0">4</span>
                    <span>Success message will show if GPS was detected</span>
                  </li>
                </ol>
              </div>

              <div>
                <h4 className="font-semibold text-gray-900 mb-2">Photo Requirements</h4>
                <ul className="text-sm text-gray-600 ml-4 space-y-1">
                  <li>• <strong>Supported formats:</strong> JPG, JPEG, PNG, GIF</li>
                  <li>• <strong>Maximum size:</strong> 10MB per photo</li>
                  <li>• <strong>GPS data:</strong> Automatically extracted from JPG/JPEG photos</li>
                  <li>• <strong>Best practice:</strong> Take photos directly with your smartphone camera</li>
                </ul>
              </div>

              <div>
                <h4 className="font-semibold text-gray-900 mb-2">📱 Tips for Better GPS Detection</h4>
                <div className="bg-yellow-50 p-4 rounded border border-yellow-200">
                  <ul className="text-sm text-gray-700 space-y-2">
                    <li>✓ Enable location services on your phone</li>
                    <li>✓ Allow your camera app to access location</li>
                    <li>✓ Take photos directly with camera (don't use screenshots)</li>
                    <li>✓ Ensure GPS is turned on before taking photos</li>
                    <li>✓ Wait for GPS signal if you're in a new location</li>
                  </ul>
                </div>
              </div>
            </div>
          </section>

          <section className="bg-white p-6 rounded-lg shadow-sm border">
            <h3 className="text-2xl font-semibold text-green-600 mb-4">🖼️ Viewing Your Photo Gallery</h3>
            
            <div className="space-y-4">
              <div>
                <h4 className="font-semibold text-gray-900 mb-2">Photo Gallery Features</h4>
                <ul className="text-sm text-gray-600 ml-4 space-y-1">
                  <li>• View all photos you've uploaded</li>
                  <li>• Photos displayed in a grid layout</li>
                  <li>• Each photo shows:
                    <ul className="ml-4 mt-1">
                      <li>- Plot lot number</li>
                      <li>- Your name</li>
                      <li>- Upload date and time</li>
                      <li>- GPS coordinates (if available)</li>
                    </ul>
                  </li>
                  <li>• Click on any photo to view it full size</li>
                </ul>
              </div>

              <div>
                <h4 className="font-semibold text-gray-900 mb-2">GPS Status Indicators</h4>
                <ul className="text-sm text-gray-600 space-y-2">
                  <li className="flex items-start">
                    <span className="text-green-600 mr-2">📍</span>
                    <div>
                      <strong>GPS coordinates shown:</strong> Location data successfully captured
                      <p className="text-xs text-gray-500">Example: 3.1234, 101.5678</p>
                    </div>
                  </li>
                  <li className="flex items-start">
                    <span className="text-gray-400 mr-2">📍</span>
                    <div>
                      <strong>"No GPS data":</strong> Location not available in photo
                    </div>
                  </li>
                </ul>
              </div>
            </div>
          </section>

          <section className="bg-white p-6 rounded-lg shadow-sm border">
            <h3 className="text-2xl font-semibold text-green-600 mb-4">Frequently Asked Questions</h3>
            
            <div className="space-y-4">
              <div className="border-l-4 border-gray-300 pl-4">
                <h4 className="font-semibold text-gray-900 mb-1">Why can't I see yield data?</h4>
                <p className="text-sm text-gray-600">
                  Yield data is recorded by your region manager. If you see "Not recorded," 
                  contact your region manager to update your harvest information.
                </p>
              </div>

              <div className="border-l-4 border-gray-300 pl-4">
                <h4 className="font-semibold text-gray-900 mb-1">What if my photo doesn't have GPS?</h4>
                <p className="text-sm text-gray-600">
                  The photo will still upload successfully, but location data won't be available. 
                  Make sure location services are enabled on your phone for future photos.
                </p>
              </div>

              <div className="border-l-4 border-gray-300 pl-4">
                <h4 className="font-semibold text-gray-900 mb-1">Can I delete photos?</h4>
                <p className="text-sm text-gray-600">
                  Currently, only administrators can delete photos. Contact your region manager 
                  if you need a photo removed.
                </p>
              </div>

              <div className="border-l-4 border-gray-300 pl-4">
                <h4 className="font-semibold text-gray-900 mb-1">How do I improve my yield?</h4>
                <p className="text-sm text-gray-600">
                  Consult with your region manager for advice on farming techniques. They can 
                  provide guidance based on your specific location and conditions.
                </p>
              </div>
            </div>
          </section>
        </div>
      )
    },
    technical: {
      title: 'Technical Reference',
      icon: BookOpen,
      content: (
        <div className="space-y-8">
          <h2 className="text-3xl font-bold text-gray-900">Technical Reference</h2>
          
          <section className="bg-white p-6 rounded-lg shadow-sm border">
            <h3 className="text-2xl font-semibold text-gray-800 mb-4">System Architecture</h3>
            
            <div className="space-y-4">
              <div>
                <h4 className="font-semibold text-gray-900 mb-2">Technology Stack</h4>
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="bg-blue-50 p-4 rounded">
                    <p className="font-semibold text-blue-900 mb-2">Frontend</p>
                    <ul className="text-sm text-gray-700 space-y-1">
                      <li>• HTML5, CSS3, JavaScript (ES6+)</li>
                      <li>• Chart.js for analytics visualization</li>
                      <li>• Leaflet.js for interactive maps</li>
                      <li>• Responsive design (mobile-friendly)</li>
                    </ul>
                  </div>
                  
                  <div className="bg-green-50 p-4 rounded">
                    <p className="font-semibold text-green-900 mb-2">Backend</p>
                    <ul className="text-sm text-gray-700 space-y-1">
                      <li>• PHP 7.4+</li>
                      <li>• MySQL/MariaDB database</li>
                      <li>• RESTful API architecture</li>
                      <li>• JWT-style token authentication</li>
                    </ul>
                  </div>
                </div>
              </div>

              <div>
                <h4 className="font-semibold text-gray-900 mb-2">Database Schema</h4>
                <div className="bg-gray-50 p-4 rounded font-mono text-xs overflow-x-auto">
                  <p className="font-semibold mb-2">Main Tables:</p>
                  <ul className="space-y-1">
                    <li>• <strong>users</strong> - User accounts (admin, region_manager, farmer)</li>
                    <li>• <strong>states</strong> - Malaysian states</li>
                    <li>• <strong>regions</strong> - Agricultural regions/authorities</li>
                    <li>• <strong>cooperations</strong> - PPK (farmer cooperatives)</li>
                    <li>• <strong>locations</strong> - Specific field locations</li>
                    <li>• <strong>plots</strong> - Individual farming plots</li>
                    <li>• <strong>yields</strong> - Seasonal yield records</li>
                    <li>• <strong>photos</strong> - Plot photos with GPS data</li>
                  </ul>
                </div>
              </div>
            </div>
          </section>

          <section className="bg-white p-6 rounded-lg shadow-sm border">
            <h3 className="text-2xl font-semibold text-gray-800 mb-4">API Endpoints</h3>
            
            <div className="space-y-4">
              <div className="border-l-4 border-blue-500 pl-4">
                <h4 className="font-semibold text-gray-900 mb-2">Authentication</h4>
                <div className="bg-gray-50 p-3 rounded font-mono text-xs">
                  <p><strong>POST</strong> /api/auth/login.php</p>
                  <p className="text-gray-600 mt-1">Body: {`{ phone, password }`}</p>
                  <p className="text-gray-600">Returns: {`{ success, token, user }`}</p>
                </div>
              </div>

              <div className="border-l-4 border-green-500 pl-4">
                <h4 className="font-semibold text-gray-900 mb-2">User Management</h4>
                <div className="bg-gray-50 p-3 rounded font-mono text-xs space-y-2">
                  <div>
                    <p><strong>GET</strong> /api/admin/get_users.php</p>
                    <p className="text-gray-600">Returns: {`{ success, users[] }`}</p>
                  </div>
                  <div>
                    <p><strong>POST</strong> /api/admin/create_user.php</p>
                    <p className="text-gray-600">Body: {`{ name, phone, password, role, location_id }`}</p>
                  </div>
                  <div>
                    <p><strong>POST</strong> /api/admin/update_user.php</p>
                    <p className="text-gray-600">Body: {`{ user_id, name, phone, role, location_id }`}</p>
                  </div>
                  <div>
                    <p><strong>POST</strong> /api/admin/delete_user.php</p>
                    <p className="text-gray-600">Body: {`{ user_id }`}</p>
                  </div>
                </div>
              </div>

              <div className="border-l-4 border-purple-500 pl-4">
                <h4 className="font-semibold text-gray-900 mb-2">Plot Management</h4>
                <div className="bg-gray-50 p-3 rounded font-mono text-xs space-y-2">
                  <div>
                    <p><strong>GET</strong> /api/plots/get_plots.php</p>
                    <p className="text-gray-600">Returns: {`{ success, plots[] }`}</p>
                  </div>
                  <div>
                    <p><strong>POST</strong> /api/plots/create_plot.php</p>
                    <p className="text-gray-600">Body: {`{ plot_lot, farmer_id, location_id }`}</p>
                  </div>
                  <div>
                    <p><strong>POST</strong> /api/plots/update_yield.php</p>
                    <p className="text-gray-600">Body: {`{ plot_id, year, season, yield_kg, notes }`}</p>
                  </div>
                  <div>
                    <p><strong>POST</strong> /api/plots/delete_plot.php</p>
                    <p className="text-gray-600">Body: {`{ plot_id }`}</p>
                  </div>
                </div>
              </div>

              <div className="border-l-4 border-orange-500 pl-4">
                <h4 className="font-semibold text-gray-900 mb-2">Location Hierarchy</h4>
                <div className="bg-gray-50 p-3 rounded font-mono text-xs space-y-2">
                  <div>
                    <p><strong>GET</strong> /api/locations/get_hierarchy.php</p>
                    <p className="text-gray-600">Returns: {`{ success, states[], regions[], cooperations[], locations[] }`}</p>
                  </div>
                  <div>
                    <p><strong>POST</strong> /api/locations/add_state.php</p>
                    <p className="text-gray-600">Body: {`{ state_code, state_name }`}</p>
                  </div>
                  <div>
                    <p><strong>POST</strong> /api/locations/add_region.php</p>
                    <p className="text-gray-600">Body: {`{ state_id, region_code, region_name, authority }`}</p>
                  </div>
                  <div>
                    <p><strong>POST</strong> /api/locations/add_cooperation.php</p>
                    <p className="text-gray-600">Body: {`{ region_id, cooperation_code, cooperation_name }`}</p>
                  </div>
                  <div>
                    <p><strong>POST</strong> /api/locations/add_location.php</p>
                    <p className="text-gray-600">Body: {`{ cooperation_id, location_name }`}</p>
                  </div>
                </div>
              </div>

              <div className="border-l-4 border-pink-500 pl-4">
                <h4 className="font-semibold text-gray-900 mb-2">Photo Management</h4>
                <div className="bg-gray-50 p-3 rounded font-mono text-xs space-y-2">
                  <div>
                    <p><strong>GET</strong> /api/photos/get_photos.php</p>
                    <p className="text-gray-600">Returns: {`{ success, photos[] }`}</p>
                  </div>
                  <div>
                    <p><strong>POST</strong> /api/photos/upload.php</p>
                    <p className="text-gray-600">Body: FormData {`{ photo: File, plot_id }`}</p>
                    <p className="text-gray-600">Returns: {`{ success, photo_id, filepath, latitude, longitude }`}</p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="bg-white p-6 rounded-lg shadow-sm border">
            <h3 className="text-2xl font-semibold text-gray-800 mb-4">Security Features</h3>
            
            <div className="space-y-4">
              <div>
                <h4 className="font-semibold text-gray-900 mb-2">Authentication & Authorization</h4>
                <ul className="text-sm text-gray-700 ml-4 space-y-1">
                  <li>• Token-based authentication (Base64 encoded JWT-style)</li>
                  <li>• Password hashing using PHP BCrypt</li>
                  <li>• Role-based access control (RBAC)</li>
                  <li>• API endpoints validate user roles before data access</li>
                </ul>
              </div>

              <div>
                <h4 className="font-semibold text-gray-900 mb-2">Data Protection</h4>
                <ul className="text-sm text-gray-700 ml-4 space-y-1">
                  <li>• SQL injection prevention via prepared statements</li>
                  <li>• CORS headers configured for secure cross-origin requests</li>
                  <li>• File upload validation (type, size, extension)</li>
                  <li>• Unique constraints on critical fields (phone, plot_lot)</li>
                </ul>
              </div>

              <div>
                <h4 className="font-semibold text-gray-900 mb-2">Data Isolation</h4>
                <ul className="text-sm text-gray-700 ml-4 space-y-1">
                  <li>• Farmers: Can only view their own plots and photos</li>
                  <li>• Region Managers: Access limited to their assigned region</li>
                  <li>• Administrators: Full system access</li>
                  <li>• Soft delete for location hierarchy (maintains data integrity)</li>
                </ul>
              </div>
            </div>
          </section>

          <section className="bg-white p-6 rounded-lg shadow-sm border">
            <h3 className="text-2xl font-semibold text-gray-800 mb-4">GPS Photo Processing</h3>
            
            <div className="space-y-4">
              <div>
                <h4 className="font-semibold text-gray-900 mb-2">EXIF Data Extraction</h4>
                <p className="text-sm text-gray-700 mb-2">
                  The system automatically extracts GPS coordinates from photo metadata (EXIF):
                </p>
                <ul className="text-sm text-gray-700 ml-4 space-y-1">
                  <li>• Supported for JPG/JPEG files only</li>
                  <li>• Extracts GPSLatitude and GPSLongitude</li>
                  <li>• Converts degrees/minutes/seconds to decimal format</li>
                  <li>• Handles hemisphere references (N/S, E/W)</li>
                  <li>• Stores as decimal degrees in database</li>
                </ul>
              </div>

              <div className="bg-gray-50 p-4 rounded">
                <h4 className="font-semibold text-gray-900 mb-2">Coordinate Format</h4>
                <div className="font-mono text-xs">
                  <p className="mb-2"><strong>Input (EXIF):</strong></p>
                  <p className="text-gray-600 ml-4">
                    GPSLatitude: [3/1, 7/1, 45/100]<br />
                    GPSLatitudeRef: "N"
                  </p>
                  <p className="mt-3 mb-2"><strong>Output (Decimal):</strong></p>
                  <p className="text-gray-600 ml-4">
                    Latitude: 3.1292 (3° 7' 45" N)
                  </p>
                </div>
              </div>

              <div>
                <h4 className="font-semibold text-gray-900 mb-2">Map Integration</h4>
                <ul className="text-sm text-gray-700 ml-4 space-y-1">
                  <li>• OpenStreetMap tiles via Leaflet.js</li>
                  <li>• Custom markers with photo count indicators</li>
                  <li>• Color-coded by region</li>
                  <li>• Interactive popups with plot details</li>
                  <li>• Automatic bounds fitting to markers</li>
                </ul>
              </div>
            </div>
          </section>

          <section className="bg-white p-6 rounded-lg shadow-sm border">
            <h3 className="text-2xl font-semibold text-gray-800 mb-4">Browser Compatibility</h3>
            
            <div className="grid md:grid-cols-2 gap-4">
              <div className="bg-green-50 p-4 rounded">
                <p className="font-semibold text-green-900 mb-2">✓ Supported Browsers</p>
                <ul className="text-sm text-gray-700 space-y-1">
                  <li>• Chrome 90+</li>
                  <li>• Firefox 88+</li>
                  <li>• Safari 14+</li>
                  <li>• Edge 90+</li>
                </ul>
              </div>

              <div className="bg-red-50 p-4 rounded">
                <p className="font-semibold text-red-900 mb-2">✕ Unsupported</p>
                <ul className="text-sm text-gray-700 space-y-1">
                  <li>• Internet Explorer 11</li>
                  <li>• Legacy Edge</li>
                  <li>• Mobile Opera Mini</li>
                </ul>
              </div>
            </div>
          </section>
        </div>
      )
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col font-sans">
      {/* Header */}
      <header className="bg-green-600 text-white shadow-lg sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <BookOpen className="w-8 h-8" />
            <div>
              <h1 className="text-xl md:text-2xl font-bold">Paddy Guard Docs</h1>
              <p className="text-green-100 text-xs md:text-sm hidden md:block">
                Complete User Guide & Reference
              </p>
            </div>
          </div>
          
          {/* Mobile Menu Toggle */}
          <button 
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="md:hidden p-2 rounded hover:bg-green-700 transition-colors focus:outline-none"
          >
            {sidebarOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </header>

      <div className="flex flex-1 max-w-7xl mx-auto w-full relative">
        {/* Sidebar Navigation */}
        <aside 
          className={`
            fixed inset-y-0 left-0 z-40 w-72 bg-white shadow-xl transform transition-transform duration-300 ease-in-out border-r border-gray-200
            md:relative md:translate-x-0 md:shadow-none md:block
            ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}
            mt-16 md:mt-0
          `}
        >
          <div className="p-4 sticky top-0">
            <h2 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-4 px-2">
              Documentation Map
            </h2>
            <nav className="space-y-1">
              {Object.entries(sections).map(([key, section]) => {
                const Icon = section.icon;
                const isActive = activeSection === key;
                return (
                  <button
                    key={key}
                    onClick={() => {
                      setActiveSection(key);
                      setSidebarOpen(false);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className={`
                      w-full flex items-center space-x-3 px-4 py-3 rounded-lg transition-all duration-200 group
                      ${isActive 
                        ? 'bg-green-50 text-green-700 shadow-sm border border-green-100' 
                        : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                      }
                    `}
                  >
                    <Icon 
                      size={20} 
                      className={isActive ? 'text-green-600' : 'text-gray-400 group-hover:text-gray-600'} 
                    />
                    <span className="font-medium">{section.title}</span>
                    {isActive && <ChevronRight className="ml-auto w-4 h-4 text-green-600" />}
                  </button>
                );
              })}
            </nav>
            
            {/* Contextual Help Box in Sidebar */}
            <div className="mt-8 bg-blue-50 rounded-lg p-4 border border-blue-100">
              <h4 className="font-semibold text-blue-900 text-sm mb-1">Need Support?</h4>
              <p className="text-xs text-blue-700 mb-2">
                Contact the Paddy Guard technical team for system issues.
              </p>
              <div className="text-xs font-mono bg-white p-2 rounded border border-blue-200 text-blue-800">
                support@paddyguard.my
              </div>
            </div>
          </div>
        </aside>

        {/* Main Content Area */}
        <main className="flex-1 min-w-0 bg-gray-50">
          <div className="max-w-4xl mx-auto p-4 md:p-8 pb-24">
            {sections[activeSection].content}
          </div>
        </main>
      </div>

      {/* Mobile Overlay Backdrop */}
      {sidebarOpen && (
        <div 
          className="fixed inset-0 bg-black bg-opacity-50 z-30 md:hidden backdrop-blur-sm"
          onClick={() => setSidebarOpen(false)}
        />
      )}
    </div>
  );
};

export default PaddyGuardDocs;